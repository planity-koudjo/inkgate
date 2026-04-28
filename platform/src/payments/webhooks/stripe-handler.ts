import logging from '@tryghost/logging';
import type Stripe from 'stripe';
import { isProcessed, markProcessed } from '../../lib/dedup';
import { enqueue } from '../../lib/fulfillment-queue';

type StripeEventHandler = (data: Stripe.Event['data']['object']) => Promise<Record<string, unknown>>;

const STRIPE_EVENT_HANDLERS: Partial<Record<Stripe.Event['type'], StripeEventHandler>> = {
    'checkout.session.completed': async (obj) => {
        const session = obj as Stripe.Checkout.Session;
        logging.info(`[payments] checkout.complete session=${session.id} mode=${session.mode}`);
        if (session.mode === 'payment') {
            const meta = (session.metadata ?? {}) as Record<string, string>;
            const fulfillResult = await enqueue(session.id, meta);
            return { processed: true, type: 'checkout.complete', flow: 'purchase', sessionId: session.id, ...fulfillResult };
        }
        // TODO: update Ghost member tier (subscription checkout)
        return { processed: true, type: 'checkout.complete', flow: 'subscription', sessionId: session.id };
    },

    'customer.subscription.updated': async (obj) => {
        const sub = obj as Stripe.Subscription;
        // TODO: sync Ghost member tier from sub.items.data[0].price.id
        logging.info(`[payments] subscription.updated id=${sub.id} status=${sub.status}`);
        return { processed: true, type: 'subscription.updated', id: sub.id };
    },

    'customer.subscription.deleted': async (obj) => {
        const sub = obj as Stripe.Subscription;
        // TODO: downgrade Ghost member to free tier
        logging.info(`[payments] subscription.deleted id=${sub.id}`);
        return { processed: true, type: 'subscription.deleted', id: sub.id };
    },

    'invoice.payment_failed': async (obj) => {
        const invoice = obj as Stripe.Invoice;
        // TODO: notify member, start grace period
        logging.info(`[payments] payment.failed invoice=${invoice.id}`);
        return { processed: true, type: 'payment.failed', invoiceId: invoice.id };
    },
};

export async function handleStripeWebhook(event: Stripe.Event): Promise<Record<string, unknown>> {
    if (isProcessed(event.id)) {
        return { skipped: true, eventId: event.id };
    }

    const handler = STRIPE_EVENT_HANDLERS[event.type];
    if (!handler) {
        return { unhandled: true, type: event.type };
    }

    const result = await handler(event.data.object);
    markProcessed(event.id);
    return result;
}
