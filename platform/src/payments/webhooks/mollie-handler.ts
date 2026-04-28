import logging from '@tryghost/logging';
import { SequenceType } from '@mollie/api-client';
import type { Payment } from '@mollie/api-client';
import { isProcessed, markProcessed } from '../../lib/dedup';
import { enqueue } from '../../lib/fulfillment-queue';

type MollieStatusHandler = (payment: Payment) => Promise<Record<string, unknown>>;

const onPaid: MollieStatusHandler = async (payment) => {
    logging.info(`[payments] mollie.paid id=${payment.id} seq=${payment.sequenceType}`);
    if (payment.sequenceType === SequenceType.oneoff) {
        const meta = (payment.metadata ?? {}) as Record<string, string>;
        const fulfillResult = await enqueue(payment.id, meta);
        return { processed: true, type: 'paid', flow: 'purchase', paymentId: payment.id, ...fulfillResult };
    }
    // TODO: update Ghost member tier (first / recurring subscription payment)
    return { processed: true, type: 'paid', flow: 'subscription', paymentId: payment.id };
};

const onFailed: MollieStatusHandler = async (payment) => {
    // TODO: notify member
    logging.info(`[payments] mollie.${payment.status} id=${payment.id}`);
    return { processed: true, type: payment.status, paymentId: payment.id };
};

const MOLLIE_STATUS_HANDLERS: Record<string, MollieStatusHandler> = {
    paid: onPaid,
    failed: onFailed,
    canceled: onFailed,
    expired: onFailed,
};

export async function handleMollieWebhook(payment: Payment): Promise<Record<string, unknown>> {
    if (isProcessed(payment.id)) {
        return { skipped: true, paymentId: payment.id };
    }

    const handler = MOLLIE_STATUS_HANDLERS[payment.status];
    if (!handler) {
        return { unhandled: true, status: payment.status };
    }

    const result = await handler(payment);
    markProcessed(payment.id);
    return result;
}
