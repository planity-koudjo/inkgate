import logging from '@tryghost/logging';
import { BookvaultProvider } from '../providers/bookvault';
import { PrintfulProvider } from '../providers/printful';

const ORDER_PREFIX = 'INKGATE';
export const ALLOWED_FULFILLERS = ['bookvault', 'printful', 'download'] as const;

export interface RecipientAddress {
    name: string;
    email: string;
    address1: string;
    city: string;
    country: string;
    zip: string;
    phone?: string;
}
type Fulfiller = (typeof ALLOWED_FULFILLERS)[number];

const REQUIRED_FIELDS: Record<Fulfiller, string[]> = {
    printful:  ['variant_id', 'print_file_url', 'recipient_name', 'recipient_email', 'recipient_address1', 'recipient_city', 'recipient_country', 'recipient_zip'],
    bookvault: ['isbn', 'recipient_name', 'recipient_email', 'recipient_address1', 'recipient_city', 'recipient_country', 'recipient_zip'],
    download:  ['file_id'],
};

function validateMeta(fulfiller: Fulfiller, metadata: Record<string, string>): void {
    for (const field of REQUIRED_FIELDS[fulfiller]) {
        if (!metadata[field]) {
            throw new Error(`[fulfillment] Missing required metadata field: ${field} (fulfiller=${fulfiller})`);
        }
    }
    if (fulfiller === 'printful' && !(Number(metadata['variant_id']) > 0)) {
        throw new Error('[fulfillment] variant_id must be a positive integer');
    }
}

function recipientFromMeta(metadata: Record<string, string>): RecipientAddress {
    return {
        name:     metadata['recipient_name']     ?? '',
        email:    metadata['recipient_email']    ?? '',
        address1: metadata['recipient_address1'] ?? '',
        city:     metadata['recipient_city']     ?? '',
        country:  metadata['recipient_country']  ?? '',
        zip:      metadata['recipient_zip']      ?? '',
        phone:    metadata['recipient_phone'],
    };
}

type FulfillerHandler = (
    paymentId: string,
    metadata: Record<string, string>,
) => Promise<Record<string, unknown>>;

const FULFILLER_HANDLERS: Record<Fulfiller, FulfillerHandler> = {
    bookvault: async (paymentId, metadata) => {
        const isbn = metadata['isbn'] ?? '';
        const provider = new BookvaultProvider();
        const result = await provider.createOrder(
            `${ORDER_PREFIX}-${paymentId}`,
            isbn,
            1,
            recipientFromMeta(metadata),
        );
        logging.info(`[fulfillment] bookvault order created podRef=${result.podRef}`);
        return { fulfiller: 'bookvault', externalOrderId: String(result.podRef), ...result };
    },

    printful: async (paymentId, metadata) => {
        const printFileUrl = metadata['print_file_url'] ?? '';
        const variantId = Number(metadata['variant_id'] ?? 0);
        const priceEur = metadata['price_eur'] ?? '0.00';
        if (!printFileUrl.startsWith('https://')) {
            throw new Error(`[fulfillment] print_file_url must use https:// (got: ${printFileUrl.slice(0, 20)})`);
        }
        const provider = new PrintfulProvider();
        const result = await provider.createOrder(
            `${ORDER_PREFIX}-${paymentId}`,
            variantId,
            printFileUrl,
            1,
            recipientFromMeta(metadata),
            priceEur,
        );
        logging.info(`[fulfillment] printful order created id=${result.id}`);
        return { fulfiller: 'printful', externalOrderId: String(result.id), ...result };
    },

    download: async (paymentId, metadata) => {
        const fileId = metadata['file_id'] ?? '';
        logging.info(`[fulfillment] download purchase paymentId=${paymentId} fileId=${fileId}`);
        return { fulfiller: 'download', fileId };
    },
};

export async function triggerFulfillment(
    paymentId: string,
    metadata: Record<string, string>,
): Promise<Record<string, unknown>> {
    const fulfiller = metadata['fulfiller'];
    if (!ALLOWED_FULFILLERS.includes(fulfiller as Fulfiller)) {
        throw new Error(`Invalid fulfiller`);
    }
    validateMeta(fulfiller as Fulfiller, metadata);
    return FULFILLER_HANDLERS[fulfiller as Fulfiller](paymentId, metadata);
}
