import logging from '@tryghost/logging';
import type Stripe from 'stripe';
import { claimEvent } from '../../lib/dedup';
import { enqueue } from '../../lib/fulfillment-queue';
import { updateStatus, setExternalOrderId } from '../../purchases/order-repo';
import { updateGhostMemberTier, invalidateMemberTierCache } from '../../lib/ghost-client';
import { sendEmail } from '../../lib/email';
import { buildSubscriptionCancelledEmail, buildPaymentFailedEmail } from '../../purchases/fulfillment/emails';
import { TIERS } from '../base';
import type { Tier } from '../base';

function getPriceIds(): Record<Tier, string> {
    return {
        lecteur: process.env.STRIPE_PRICE_LECTEUR ?? '',
        intime: process.env.STRIPE_PRICE_INTIME ?? '',
        collector: process.env.STRIPE_PRICE_COLLECTOR ?? '',
    };
}

type StripeEventHandler = (data: Stripe.Event['data']['object']) => Promise<Record<string, unknown>>;


const STRIPE_EVENT_HANDLERS: Partial<Record<Stripe.Event['type'], StripeEventHandler>> = {
    'checkout.session.completed': async (obj) => {
        const session = obj as Stripe.Checkout.Session;
        logging.info(`[payments] checkout.complete session=${session.id} mode=${session.mode}`);
        if (session.mode === 'payment') {
            const meta = (session.metadata ?? {}) as Record<string, string>;
            const fulfillResult = await enqueue(session.id, meta);
            await updateStatus(session.id, 'fulfillment_sent').catch((err: unknown) => {
                logging.warn(`[payments] order status update failed session=${session.id}: ${(err as Error).message}`);
            });
            const externalId = typeof fulfillResult['externalOrderId'] === 'string' ? fulfillResult['externalOrderId'] : null;
            if (externalId) {
                await setExternalOrderId(session.id, externalId).catch((err: unknown) => {
                    logging.warn(`[payments] external order id update failed session=${session.id}: ${(err as Error).message}`);
                });
            }
            return { processed: true, type: 'checkout.complete', flow: 'purchase', sessionId: session.id, ...fulfillResult };
        }
        // subscription checkout — sync tier to Ghost
        const ghostMemberId = session.metadata?.ghost_member_id;
        const tier = session.metadata?.tier;
        if (!ghostMemberId || !tier || !TIERS.includes(tier as Tier)) {
            logging.warn(`[payments] checkout.subscription missing/invalid metadata session=${session.id} tier=${tier} memberId=${ghostMemberId}`);
            return { processed: false, type: 'checkout.complete', flow: 'subscription', sessionId: session.id };
        }
        await updateGhostMemberTier(ghostMemberId, tier);
        invalidateMemberTierCache(ghostMemberId);
        logging.info(`[payments] checkout.subscription tier=${tier} memberId=${ghostMemberId} session=${session.id}`);
        return { processed: true, type: 'checkout.complete', flow: 'subscription', sessionId: session.id, tier };
    },

    'customer.subscription.updated': async (obj) => {
        const sub = obj as Stripe.Subscription;
        const ghostMemberId = sub.metadata?.ghost_member_id;
        const priceId = (sub.items.data[0]?.price as Stripe.Price | undefined)?.id;
        const tier = Object.entries(getPriceIds()).find(([, pid]) => pid && pid === priceId)?.[0];
        if (!ghostMemberId || !tier) {
            logging.warn(`[payments] subscription.updated missing metadata/price sub=${sub.id} priceId=${priceId} memberId=${ghostMemberId}`);
            return { processed: false, type: 'subscription.updated', id: sub.id };
        }
        await updateGhostMemberTier(ghostMemberId, tier);
        invalidateMemberTierCache(ghostMemberId);
        logging.info(`[payments] subscription.updated tier=${tier} memberId=${ghostMemberId} sub=${sub.id}`);
        return { processed: true, type: 'subscription.updated', id: sub.id, tier };
    },

    'customer.subscription.deleted': async (obj) => {
        const sub = obj as Stripe.Subscription;
        const ghostMemberId = sub.metadata?.ghost_member_id;
        const email = sub.metadata?.email ?? null;
        if (!ghostMemberId) {
            logging.warn(`[payments] subscription.deleted missing ghost_member_id sub=${sub.id}`);
            return { processed: false, type: 'subscription.deleted', id: sub.id };
        }
        await updateGhostMemberTier(ghostMemberId, 'free');
        invalidateMemberTierCache(ghostMemberId);
        logging.info(`[payments] subscription.deleted downgraded memberId=${ghostMemberId} sub=${sub.id}`);
        if (email) {
            sendEmail({
                to: { email },
                subject: `Votre abonnement ${process.env.SITE_NAME ?? 'Inkgate'} a été résilié`,
                html: buildSubscriptionCancelledEmail(),
            }).catch((err: unknown) => {
                logging.warn(`[payments] subscription.deleted email failed memberId=${ghostMemberId}: ${(err as Error).message}`);
            });
        }
        return { processed: true, type: 'subscription.deleted', id: sub.id };
    },

    'invoice.payment_failed': async (obj) => {
        const invoice = obj as Stripe.Invoice;
        logging.info(`[payments] payment.failed invoice=${invoice.id}`);
        const email = invoice.customer_email;
        if (email) {
            sendEmail({
                to: { email },
                subject: `Votre paiement ${process.env.SITE_NAME ?? 'Inkgate'} a échoué`,
                html: buildPaymentFailedEmail(),
            }).catch((err: unknown) => {
                logging.warn(`[payments] payment.failed email failed invoice=${invoice.id}: ${(err as Error).message}`);
            });
        }
        return { processed: true, type: 'payment.failed', invoiceId: invoice.id };
    },
};

export async function handleStripeWebhook(event: Stripe.Event): Promise<Record<string, unknown>> {
    const handler = STRIPE_EVENT_HANDLERS[event.type];
    if (!handler) {
        return { unhandled: true, type: event.type };
    }

    // Execute handler FIRST so enqueue (external call) runs before claiming.
    // If enqueue throws, event stays unclaimed → Stripe retry can re-attempt.
    const result = await handler(event.data.object);

    if (!await claimEvent(event.id)) {
        return { skipped: true, eventId: event.id };
    }

    return result;
}
