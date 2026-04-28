import { triggerFulfillment } from '../purchases/fulfillment/trigger';

export async function enqueue(
    paymentId: string,
    metadata: Record<string, string>,
): Promise<Record<string, unknown>> {
    // Synchronous today — swap body for BullMQ/pg-boss when scale requires it
    return triggerFulfillment(paymentId, metadata);
}
