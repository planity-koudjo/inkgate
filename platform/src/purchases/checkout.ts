import { getProvider } from '../payments/index';

export interface PurchaseProduct {
    type: 'book' | 'poster' | 'digital';
    fulfiller: 'bookvault' | 'printful' | 'download';
    title: string;
    priceEur: number;
    isbn?: string;
    variantId?: number;
    printFileUrl?: string;
}

export interface PurchaseCustomer {
    name: string;
    email: string;
    address: {
        line1: string;
        city: string;
        country: string;
        zip: string;
        phone?: string;
    };
}

export async function createCheckout(product: PurchaseProduct, customer: PurchaseCustomer) {
    const metadata: Record<string, string> = {
        type: 'purchase',
        fulfiller: product.fulfiller,
        product_title: product.title,
        price_eur: product.priceEur.toFixed(2),
        recipient_name: customer.name,
        recipient_email: customer.email,
        recipient_address1: customer.address.line1,
        recipient_city: customer.address.city,
        recipient_country: customer.address.country,
        recipient_zip: customer.address.zip,
    };

    if (customer.address.phone) metadata['recipient_phone'] = customer.address.phone;
    if (product.isbn) metadata['isbn'] = product.isbn;
    if (product.variantId) metadata['variant_id'] = String(product.variantId);
    if (product.printFileUrl) metadata['print_file_url'] = product.printFileUrl;

    return getProvider().createOneTimePayment({ name: product.title }, product.priceEur, metadata);
}
