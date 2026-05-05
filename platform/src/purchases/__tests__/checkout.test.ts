import { createCheckout } from '../checkout';
import type { PurchaseProduct, PurchaseCustomer } from '../checkout';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

const mockCreateOneTimePayment = jest.fn();

jest.mock('../../payments/index', () => ({
    getProvider: jest.fn(() => ({ createOneTimePayment: mockCreateOneTimePayment })),
}));

const baseCustomer: PurchaseCustomer = {
    name: 'Alice',
    email: 'alice@example.com',
    address: { line1: '1 rue de Rivoli', city: 'Paris', country: 'FR', zip: '75001' },
};

const bookvaultProduct: PurchaseProduct = {
    type: 'book',
    fulfiller: 'bookvault',
    title: 'Dun Noir Obscur',
    priceEur: 19.99,
    isbn: '978-3-16-148410-0',
};

const printfulProduct: PurchaseProduct = {
    type: 'poster',
    fulfiller: 'printful',
    title: 'Affiche',
    priceEur: 29,
    variantId: 42,
    printFileUrl: 'https://files.example.com/poster.pdf',
};

beforeEach(() => {
    mockCreateOneTimePayment.mockResolvedValue({ checkoutUrl: 'https://pay.example.com/session_1', paymentId: 'cs_test_1' });
});

describe('createCheckout — metadata', () => {
    it('bookvault product → metadata contient fulfiller, isbn, price_eur', async () => {
        await createCheckout(bookvaultProduct, baseCustomer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['fulfiller']).toBe('bookvault');
        expect(meta['isbn']).toBe('978-3-16-148410-0');
        expect(meta['price_eur']).toBe('19.99');
    });

    it('printful product → metadata contient variant_id, print_file_url', async () => {
        await createCheckout(printfulProduct, baseCustomer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['fulfiller']).toBe('printful');
        expect(meta['variant_id']).toBe('42');
        expect(meta['print_file_url']).toBe('https://files.example.com/poster.pdf');
        expect(meta['isbn']).toBeUndefined();
    });

    it('priceEur formaté en toFixed(2)', async () => {
        await createCheckout({ ...bookvaultProduct, priceEur: 29 }, baseCustomer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['price_eur']).toBe('29.00');
    });

    it('customer fields mappés dans metadata', async () => {
        await createCheckout(bookvaultProduct, baseCustomer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['recipient_name']).toBe('Alice');
        expect(meta['recipient_email']).toBe('alice@example.com');
        expect(meta['recipient_address1']).toBe('1 rue de Rivoli');
        expect(meta['recipient_city']).toBe('Paris');
        expect(meta['recipient_country']).toBe('FR');
        expect(meta['recipient_zip']).toBe('75001');
    });

    it('customer avec phone → recipient_phone présent', async () => {
        const customer = { ...baseCustomer, address: { ...baseCustomer.address, phone: '+33612345678' } };
        await createCheckout(bookvaultProduct, customer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['recipient_phone']).toBe('+33612345678');
    });

    it('customer sans phone → recipient_phone absent', async () => {
        await createCheckout(bookvaultProduct, baseCustomer);
        const meta = mockCreateOneTimePayment.mock.calls[0][2] as Record<string, string>;
        expect(meta['recipient_phone']).toBeUndefined();
    });
});

describe('createCheckout — appel provider', () => {
    it('appelle createOneTimePayment avec le bon titre et prix', async () => {
        await createCheckout(bookvaultProduct, baseCustomer);
        expect(mockCreateOneTimePayment).toHaveBeenCalledWith(
            { name: 'Dun Noir Obscur' },
            19.99,
            expect.any(Object),
        );
    });

    it('retourne la valeur de createOneTimePayment', async () => {
        const result = await createCheckout(bookvaultProduct, baseCustomer);
        expect(result).toEqual({ checkoutUrl: 'https://pay.example.com/session_1', paymentId: 'cs_test_1' });
    });
});
