import logging from '@tryghost/logging';
import { claimEvent } from '../../lib/dedup';
import { getByExternalOrderId, updateStatusByExternalId } from '../order-repo';
import { sendEmail } from '../../lib/email';
import { buildShipmentEmail, buildOrderFailedAlertEmail } from './emails';

const PrintfulEventType = {
    PACKAGE_SHIPPED: 'package_shipped',
    SHIPMENT_SENT: 'shipment_sent',
    ORDER_FAILED: 'order_failed',
    ORDER_CANCELED: 'order_canceled',
} as const;

const SHIPMENT_EVENT_TYPES = new Set<string>([PrintfulEventType.PACKAGE_SHIPPED, PrintfulEventType.SHIPMENT_SENT]);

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
    // Shipment events: use shipment.id — one order can have multiple shipments (split fulfillment)
    const isShipmentEvent = SHIPMENT_EVENT_TYPES.has(payload.type);
    const eventId = isShipmentEvent
        ? (payload.data.shipment?.id ?? payload.data.order?.id)
        : (payload.data.order?.id ?? payload.data.shipment?.id);
    if (eventId == null) {
        logging.warn(`[fulfillment] printful missing id type=${payload.type} — skipping`);
        return { skipped: true, reason: 'missing_id', type: payload.type };
    }
    const key = `pf:${payload.type}:${eventId}`;
    if (!await claimEvent(key)) {
        return { skipped: true, type: payload.type };
    }

    switch (payload.type) {
        case PrintfulEventType.PACKAGE_SHIPPED:
        case PrintfulEventType.SHIPMENT_SENT: {
            const { shipment, order } = payload.data;
            logging.info(`[fulfillment] printful.shipped externalId=${order?.external_id} tracking=${shipment?.tracking_number}`);
            if (order?.id != null) {
                getByExternalOrderId('printful', String(order.id))
                    .then(orderRow => {
                        if (!orderRow) return;
                        return sendEmail({
                            to: { email: orderRow.email },
                            subject: 'Votre commande est en route',
                            html: buildShipmentEmail({
                                trackingNumber: shipment?.tracking_number,
                                trackingUrl:    shipment?.tracking_url,
                                carrier:        shipment?.carrier,
                            }),
                        });
                    })
                    .catch((err: unknown) => logging.warn(`[fulfillment] printful email failed orderId=${order?.id}: ${(err as Error).message}`));
            }
            break;
        }
        case PrintfulEventType.ORDER_FAILED: {
            const failedExternalId = payload.data.order?.external_id ?? 'unknown';
            const failedOrderId    = payload.data.order?.id ?? 'unknown';
            logging.warn(`[fulfillment] printful.order_failed externalId=${failedExternalId}`);
            if (process.env.ADMIN_ALERT_EMAIL) {
                sendEmail({
                    to: { email: process.env.ADMIN_ALERT_EMAIL },
                    subject: `[Inkgate] Printful order failed — ${failedExternalId}`,
                    html: buildOrderFailedAlertEmail({ provider: 'Printful', externalId: failedExternalId, orderId: failedOrderId }),
                }).catch((err: unknown) => logging.warn(`[fulfillment] alert email failed: ${(err as Error).message}`));
            }
            break;
        }
        case PrintfulEventType.ORDER_CANCELED:
            logging.info(`[fulfillment] printful.order_canceled externalId=${payload.data.order?.external_id}`);
            break;
        default:
            return { unhandled: true, type: payload.type };
    }

    const printfulOrderId = payload.data.order?.id;
    if (printfulOrderId != null) {
        const orderStatus =
            payload.type === PrintfulEventType.ORDER_FAILED ? 'failed' as const
            : payload.type === PrintfulEventType.ORDER_CANCELED ? 'canceled' as const
            : 'shipped' as const;
        await updateStatusByExternalId('printful', String(printfulOrderId), orderStatus).catch((err: unknown) => {
            logging.warn(`[fulfillment] printful order status update failed orderId=${printfulOrderId}: ${(err as Error).message}`);
        });
    }

    return { processed: true, type: payload.type };
}
