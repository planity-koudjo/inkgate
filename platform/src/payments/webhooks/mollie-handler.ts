import logging from '@tryghost/logging';
import { SequenceType } from '@mollie/api-client';
import type { Payment } from '@mollie/api-client';
import { claimEvent } from '../../lib/dedup';
import { enqueue } from '../../lib/fulfillment-queue';
import { updateStatus, setExternalOrderId } from '../../purchases/order-repo';
import { updateGhostMemberTier, invalidateMemberTierCache } from '../../lib/ghost-client';
import { sendEmail } from '../../lib/email';
import { buildPaymentFailedEmail } from '../../purchases/fulfillment/emails';
import { TIERS } from '../base';
import type { Tier } from '../base';

type MollieStatusHandler = (payment: Payment) => Promise<Record<string, unknown>>;


const onPaid: MollieStatusHandler = async (payment) => {
    logging.info(`[payments] mollie.paid id=${payment.id} seq=${payment.sequenceType}`);
    if (payment.sequenceType === SequenceType.oneoff) {
        const meta = (payment.metadata ?? {}) as Record<string, string>;
        const fulfillResult = await enqueue(payment.id, meta);
        await updateStatus(payment.id, 'fulfillment_sent').catch((err: unknown) => {
            logging.warn(`[payments] order status update failed paymentId=${payment.id}: ${(err as Error).message}`);
        });
        const externalId = typeof fulfillResult['externalOrderId'] === 'string' ? fulfillResult['externalOrderId'] : null;
        if (externalId) {
            await setExternalOrderId(payment.id, externalId).catch((err: unknown) => {
                logging.warn(`[payments] external order id update failed paymentId=${payment.id}: ${(err as Error).message}`);
            });
        }
        return { processed: true, type: 'paid', flow: 'purchase', paymentId: payment.id, ...fulfillResult };
    }
    // subscription payment (first or recurring) — sync tier to Ghost
    const meta = (payment.metadata ?? {}) as Record<string, string>;
    const ghostMemberId = meta.member_id;
    const tier = meta.tier;
    if (!ghostMemberId || !tier || !TIERS.includes(tier as Tier)) {
        logging.warn(`[payments] mollie.paid subscription missing/invalid metadata payment=${payment.id} tier=${tier} memberId=${ghostMemberId}`);
        return { processed: false, type: 'paid', flow: 'subscription', paymentId: payment.id };
    }
    await updateGhostMemberTier(ghostMemberId, tier);
    invalidateMemberTierCache(ghostMemberId);
    logging.info(`[payments] mollie.paid subscription tier=${tier} memberId=${ghostMemberId} payment=${payment.id}`);
    return { processed: true, type: 'paid', flow: 'subscription', paymentId: payment.id, tier };
};

const onFailed: MollieStatusHandler = async (payment) => {
    logging.info(`[payments] mollie.${payment.status} id=${payment.id}`);
    const meta = (payment.metadata ?? {}) as Record<string, string>;
    const email = meta.member_email ?? null;
    if (email && payment.sequenceType !== SequenceType.oneoff) {
        sendEmail({
            to: { email },
            subject: `Votre paiement ${process.env.SITE_NAME ?? 'Inkgate'} a échoué`,
            html: buildPaymentFailedEmail(),
        }).catch((err: unknown) => {
            logging.warn(`[payments] mollie.${payment.status} email failed payment=${payment.id}: ${(err as Error).message}`);
        });
    }
    return { processed: true, type: payment.status, paymentId: payment.id };
};

const MOLLIE_STATUS_HANDLERS: Record<string, MollieStatusHandler> = {
    paid: onPaid,
    failed: onFailed,
    canceled: onFailed,
    expired: onFailed,
};

export async function handleMollieWebhook(payment: Payment): Promise<Record<string, unknown>> {
    const handler = MOLLIE_STATUS_HANDLERS[payment.status];
    if (!handler) {
        return { unhandled: true, status: payment.status };
    }

    // Execute handler FIRST so enqueue (external call) runs before claiming.
    // If enqueue throws, event stays unclaimed → Mollie retry can re-attempt.
    const result = await handler(payment);

    if (!await claimEvent(payment.id)) {
        return { skipped: true, paymentId: payment.id };
    }

    return result;
}
