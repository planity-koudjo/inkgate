import logging from '@tryghost/logging';
import { BookvaultProvider } from '../providers/bookvault';
import { PrintfulProvider } from '../providers/printful';

const ORDER_PREFIX = 'INKGATE';
const ALLOWED_FULFILLERS = ['bookvault', 'printful', 'download'] as const;
type Fulfiller = (typeof ALLOWED_FULFILLERS)[number];

type FulfillerHandler = (
    paymentId: string,
    metadata: Record<string, string>,
) => Promise<Record<string, unknown>>;

const FULFILLER_HANDLERS: Record<Fulfiller, FulfillerHandler> = {
    bookvault: async (paymentId, metadata) => {
        const provider = new BookvaultProvider();
        const result = await provider.createOrder(
            `${ORDER_PREFIX}-${paymentId}`,
            metadata['isbn'] ?? '',
            1,
            {
                name: metadata['recipient_name'] ?? '',
                email: metadata['recipient_email'] ?? '',
                address1: metadata['recipient_address1'] ?? '',
                city: metadata['recipient_city'] ?? '',
                country: metadata['recipient_country'] ?? '',
                zip: metadata['recipient_zip'] ?? '',
                phone: metadata['recipient_phone'],
            },
        );
        logging.info(`[fulfillment] bookvault order created podRef=${result.podRef}`);
        return { fulfiller: 'bookvault', ...result };
    },

    printful: async (paymentId, metadata) => {
        const provider = new PrintfulProvider();
        const result = await provider.createOrder(
            `${ORDER_PREFIX}-${paymentId}`,
            Number(metadata['variant_id'] ?? 0),
            metadata['print_file_url'] ?? '',
            1,
            {
                name: metadata['recipient_name'] ?? '',
                email: metadata['recipient_email'] ?? '',
                address1: metadata['recipient_address1'] ?? '',
                city: metadata['recipient_city'] ?? '',
                country: metadata['recipient_country'] ?? '',
                zip: metadata['recipient_zip'] ?? '',
            },
            metadata['price_eur'] ?? '0.00',
        );
        logging.info(`[fulfillment] printful order created id=${result.id}`);
        return { fulfiller: 'printful', ...result };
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
    const fulfiller = metadata['fulfiller'] as Fulfiller;
    if (!ALLOWED_FULFILLERS.includes(fulfiller)) {
        throw new Error(`Invalid fulfiller`);
    }
    return FULFILLER_HANDLERS[fulfiller](paymentId, metadata);
}
