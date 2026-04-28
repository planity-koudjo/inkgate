import logging from '@tryghost/logging';
import { isProcessed, markProcessed } from '../../lib/dedup';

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

export async function handleBookvaultWebhook(payload: BookvaultWebhookPayload): Promise<Record<string, unknown>> {
    const key = `bv:${payload.PodRef}:${payload.Status}`;
    if (isProcessed(key)) {
        return { skipped: true, podRef: payload.PodRef };
    }

    if (payload.Status === STATUS_DISPATCHED) {
        logging.info(`[fulfillment] bookvault.dispatched podRef=${payload.PodRef} docRef=${payload.DocRef} tracking=${payload.Tracking?.TrackingNumber}`);
        // TODO: notify customer by email
    } else {
        logging.info(`[fulfillment] bookvault.${payload.Status} podRef=${payload.PodRef} docRef=${payload.DocRef}`);
    }

    markProcessed(key);

    return { processed: true, podRef: payload.PodRef, status: payload.Status };
}
