import logging from '@tryghost/logging';
import { claimEvent } from '../../lib/dedup';
import { getByExternalOrderId, updateStatusByExternalId } from '../order-repo';
import { sendEmail } from '../../lib/email';
import { buildShipmentEmail, buildOrderFailedAlertEmail } from './emails';

interface BookvaultWebhookPayload {
    PodRef: number;
    DocRef: string;
    Status: string;
    Tracking?: {
        TrackingNumber?: string;
        CombinedURL?: string;
        ServName?: string;
        Tracked?: boolean;
    };
}

const STATUS_DISPATCHED = 'Dispatched';
// TODO: confirm exact failure status names with Bookvault support (api.bookvault.app/v3/docs)
// Help Center shows: Created, Approved, Sent to Print, Dispatched — no failure statuses documented publicly
const STATUS_ALERT = new Set(['Failed', 'Cancelled']);

export async function handleBookvaultWebhook(payload: BookvaultWebhookPayload): Promise<Record<string, unknown>> {
    // Key includes Status: each status transition (In Production → Dispatched) is a distinct event
    const key = `bv:${payload.PodRef}:${payload.Status}`;
    if (!await claimEvent(key)) {
        return { skipped: true, podRef: payload.PodRef };
    }

    if (payload.Status === STATUS_DISPATCHED) {
        logging.info(`[fulfillment] bookvault.dispatched podRef=${payload.PodRef} docRef=${payload.DocRef} tracking=${payload.Tracking?.TrackingNumber}`);
        getByExternalOrderId('bookvault', String(payload.PodRef))
            .then(orderRow => {
                if (!orderRow) return;
                return sendEmail({
                    to: { email: orderRow.email },
                    subject: 'Votre commande est en route',
                    html: buildShipmentEmail({
                        trackingNumber: payload.Tracking?.TrackingNumber,
                        trackingUrl:    payload.Tracking?.CombinedURL,
                        carrier:        payload.Tracking?.ServName,
                    }),
                });
            })
            .catch((err: unknown) => logging.warn(`[fulfillment] bookvault email failed podRef=${payload.PodRef}: ${(err as Error).message}`));
        await updateStatusByExternalId('bookvault', String(payload.PodRef), 'shipped').catch((err: unknown) => {
            logging.warn(`[fulfillment] bookvault order status update failed podRef=${payload.PodRef}: ${(err as Error).message}`);
        });
    } else {
        logging.info(`[fulfillment] bookvault.${payload.Status} podRef=${payload.PodRef} docRef=${payload.DocRef}`);
        if (STATUS_ALERT.has(payload.Status) && process.env.ADMIN_ALERT_EMAIL) {
            sendEmail({
                to: { email: process.env.ADMIN_ALERT_EMAIL },
                subject: `[Inkgate] Bookvault order ${payload.Status} — podRef ${payload.PodRef}`,
                html: buildOrderFailedAlertEmail({ provider: 'Bookvault', externalId: payload.DocRef, orderId: payload.PodRef }),
            }).catch((err: unknown) => logging.warn(`[fulfillment] bookvault alert email failed podRef=${payload.PodRef}: ${(err as Error).message}`));
        }
    }

    return { processed: true, podRef: payload.PodRef, status: payload.Status };
}
