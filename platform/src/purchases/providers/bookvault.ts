import { timedFetch } from '../../lib/timed-fetch';

export interface BookvaultRecipient {
    name: string;
    email: string;
    address1: string;
    city: string;
    country: string;
    zip: string;
    phone?: string;
}

export interface BookvaultOrderResult {
    podRef: number;
    status: string;
}

const DISPATCH_SERVICE = process.env.BOOKVAULT_DISPATCH_SERVICE ?? 'Cheapest';

export class BookvaultProvider {
    private baseUrl: string;
    private authHeader: string;

    constructor() {
        this.baseUrl = process.env.BOOKVAULT_API_URL ?? 'https://api.bookvault.app/v3';
        const key = process.env.BOOKVAULT_API_KEY ?? '';
        this.authHeader = `Basic ${Buffer.from(`${key}:${key}`).toString('base64')}`;
    }

    async createOrder(
        docRef: string,
        isbn: string,
        quantity: number,
        recipient: BookvaultRecipient,
    ): Promise<BookvaultOrderResult> {
        const res = await timedFetch(`${this.baseUrl}/Order`, {
            method: 'POST',
            headers: {
                Authorization: this.authHeader,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                DocRef: docRef,
                DispatchRequest: { RequestedService: DISPATCH_SERVICE },
                Address: {
                    Addressee: recipient.name,
                    Address1: recipient.address1,
                    Town: recipient.city,
                    Postcode: recipient.zip,
                    Country: { IsoCode: recipient.country },
                    TelNumber: recipient.phone ?? '',
                    Email: recipient.email,
                },
                OrderLines: [{ LineNumber: 1, ISBN: isbn, Quantity: quantity }],
            }),
        });

        if (!res.ok) {
            throw new Error(`Bookvault createOrder failed: ${res.status} ${await res.text()}`);
        }

        const data = await res.json() as { PodRef?: number; Progress?: string };
        if (data.PodRef == null || data.Progress == null) {
            throw new Error('Bookvault createOrder: unexpected response shape (missing PodRef or Progress)');
        }
        return { podRef: data.PodRef, status: data.Progress };
    }
}
