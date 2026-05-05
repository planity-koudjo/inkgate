import { timedFetch } from '../../lib/timed-fetch';

export interface PrintfulRecipient {
    name: string;
    email: string;
    address1: string;
    city: string;
    country: string;
    zip: string;
}

export interface PrintfulOrderResult {
    id: number;
    status: string;
}

const ORDER_STATUS_CONFIRMED = 'confirmed';

export class PrintfulProvider {
    private baseUrl = 'https://api.printful.com';
    private headers: Record<string, string>;

    constructor() {
        this.headers = {
            Authorization: `Bearer ${process.env.PRINTFUL_API_KEY ?? ''}`,
            'X-PF-Store-Id': process.env.PRINTFUL_STORE_ID ?? '',
            'Content-Type': 'application/json',
        };
    }

    async createOrder(
        externalId: string,
        variantId: number,
        printFileUrl: string,
        quantity: number,
        recipient: PrintfulRecipient,
        retailPrice: string,
    ): Promise<PrintfulOrderResult> {
        const createRes = await timedFetch(`${this.baseUrl}/orders`, {
            method: 'POST',
            headers: this.headers,
            body: JSON.stringify({
                external_id: externalId,
                recipient: {
                    name: recipient.name,
                    email: recipient.email,
                    address1: recipient.address1,
                    city: recipient.city,
                    country_code: recipient.country,
                    zip: recipient.zip,
                },
                items: [{
                    variant_id: variantId,
                    quantity,
                    retail_price: retailPrice,
                    files: [{ url: printFileUrl }],
                }],
            }),
        });

        if (!createRes.ok) {
            throw new Error(`Printful createOrder failed: ${createRes.status} ${await createRes.text()}`);
        }

        const createData = await createRes.json() as { result?: { id?: number } };
        const orderId = createData.result?.id;
        if (orderId == null) {
            throw new Error('Printful createOrder: missing result.id in response');
        }

        const confirmRes = await timedFetch(`${this.baseUrl}/orders/${orderId}/confirm`, {
            method: 'POST',
            headers: this.headers,
        });

        if (!confirmRes.ok) {
            throw new Error(`Printful confirm failed: ${confirmRes.status} ${await confirmRes.text()}`);
        }

        return { id: orderId, status: ORDER_STATUS_CONFIRMED };
    }
}
