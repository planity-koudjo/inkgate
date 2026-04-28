import logging from '@tryghost/logging';
import { isProcessed, markProcessed } from '../../lib/dedup';

interface PrintfulWebhookPayload {
    type: string;
    store: number;
    created: number;
    retries: number;
    data: {
        shipment?: {
            id: number;
            carrier: string;
            tracking_number: string;
            tracking_url: string;
        };
        order?: {
            id: number;
            external_id: string;
            status: string;
        };
    };
}

export async function handlePrintfulWebhook(payload: PrintfulWebhookPayload): Promise<Record<string, unknown>> {
    const eventId = payload.data.order?.id ?? payload.data.shipment?.id;
    const key = `pf:${payload.type}:${eventId}`;
    if (isProcessed(key)) {
        return { skipped: true, type: payload.type };
    }

    switch (payload.type) {
        case 'package_shipped':
        case 'shipment_sent': {
            const { shipment, order } = payload.data;
            logging.info(`[fulfillment] printful.shipped externalId=${order?.external_id} tracking=${shipment?.tracking_number}`);
            // TODO: notify customer by email
            break;
        }
        case 'order_failed':
            logging.warn(`[fulfillment] printful.order_failed externalId=${payload.data.order?.external_id}`);
            // TODO: alert + manual recovery
            break;
        case 'order_canceled':
            logging.info(`[fulfillment] printful.order_canceled externalId=${payload.data.order?.external_id}`);
            break;
        default:
            return { unhandled: true, type: payload.type };
    }

    markProcessed(key);

    return { processed: true, type: payload.type };
}
