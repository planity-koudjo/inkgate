import logging from '@tryghost/logging';
import type { Payment } from '@mollie/api-client';

const processed = new Map<string, number>();
const PROCESSED_TTL = 86400000;

export async function handleMollieWebhook(payment: Payment): Promise<Record<string, unknown>> {
    if (processed.has(payment.id)) {
        return { skipped: true, paymentId: payment.id };
    }

    let result: Record<string, unknown>;

    switch (payment.status) {
        case 'paid':
            result = await onPaid(payment);
            break;
        case 'failed':
        case 'canceled':
        case 'expired':
            result = await onFailed(payment);
            break;
        default:
            return { unhandled: true, status: payment.status };
    }

    processed.set(payment.id, Date.now());
    setTimeout(() => processed.delete(payment.id), PROCESSED_TTL);

    return result;
}

async function onPaid(payment: Payment): Promise<Record<string, unknown>> {
    // TODO: update Ghost member tier or fulfill one-shot order
    logging.info(`[payments] mollie.paid id=${payment.id} seq=${payment.sequenceType}`);
    return { processed: true, type: 'paid', paymentId: payment.id };
}

async function onFailed(payment: Payment): Promise<Record<string, unknown>> {
    // TODO: notify member
    logging.info(`[payments] mollie.${payment.status} id=${payment.id}`);
    return { processed: true, type: payment.status, paymentId: payment.id };
}
