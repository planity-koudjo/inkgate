import { triggerFulfillment } from '../trigger';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

const mockBookvaultCreateOrder = jest.fn();
const mockPrintfulCreateOrder = jest.fn();

jest.mock('../../providers/bookvault', () => ({
    BookvaultProvider: jest.fn().mockImplementation(() => ({
        createOrder: mockBookvaultCreateOrder,
    })),
}));

jest.mock('../../providers/printful', () => ({
    PrintfulProvider: jest.fn().mockImplementation(() => ({
        createOrder: mockPrintfulCreateOrder,
    })),
}));

const baseAddress = {
    recipient_name: 'Alice',
    recipient_email: 'alice@example.com',
    recipient_address1: '1 rue de Rivoli',
    recipient_city: 'Paris',
    recipient_country: 'FR',
    recipient_zip: '75001',
};

beforeEach(() => {
    jest.clearAllMocks();
    mockBookvaultCreateOrder.mockResolvedValue({ podRef: 1001, status: 'In Production' });
    mockPrintfulCreateOrder.mockResolvedValue({ id: 999, status: 'confirmed' });
});

describe('triggerFulfillment — fulfiller invalide', () => {
    it('fulfiller inconnu → throw Invalid fulfiller', async () => {
        await expect(triggerFulfillment('pay_1', { fulfiller: 'unknown' }))
            .rejects.toThrow('Invalid fulfiller');
    });

    it('fulfiller absent → throw', async () => {
        await expect(triggerFulfillment('pay_1', {})).rejects.toThrow();
    });
});

describe('triggerFulfillment — bookvault', () => {
    const validMeta = { fulfiller: 'bookvault', isbn: '978-3-16-148410-0', ...baseAddress };

    it('isbn manquant → throw missing isbn', async () => {
        const { isbn: _, ...meta } = validMeta;
        await expect(triggerFulfillment('pay_1', meta)).rejects.toThrow(/isbn/);
    });

    it('recipient_name manquant → throw', async () => {
        const meta = { ...validMeta, recipient_name: '' };
        await expect(triggerFulfillment('pay_1', meta)).rejects.toThrow();
    });

    it('tous champs valides → appelle BookvaultProvider.createOrder', async () => {
        await triggerFulfillment('pay_1', validMeta);
        expect(mockBookvaultCreateOrder).toHaveBeenCalledTimes(1);
    });

    it('docRef préfixé INKGATE-{paymentId}', async () => {
        await triggerFulfillment('pay_abc', validMeta);
        const docRef = mockBookvaultCreateOrder.mock.calls[0][0] as string;
        expect(docRef).toBe('INKGATE-pay_abc');
    });

    it('retourne { fulfiller: bookvault, externalOrderId: String(podRef) }', async () => {
        const result = await triggerFulfillment('pay_1', validMeta);
        expect(result['fulfiller']).toBe('bookvault');
        expect(result['externalOrderId']).toBe('1001');
    });
});

describe('triggerFulfillment — printful', () => {
    const validMeta = {
        fulfiller: 'printful',
        variant_id: '42',
        print_file_url: 'https://files.example.com/poster.pdf',
        price_eur: '29.00',
        ...baseAddress,
    };

    it('variant_id manquant → throw', async () => {
        const { variant_id: _, ...meta } = validMeta;
        await expect(triggerFulfillment('pay_1', meta)).rejects.toThrow(/variant_id/);
    });

    it('variant_id = "0" → throw variant_id must be a positive integer', async () => {
        await expect(triggerFulfillment('pay_1', { ...validMeta, variant_id: '0' }))
            .rejects.toThrow(/variant_id must be a positive integer/);
    });

    it('print_file_url http:// → throw must use https', async () => {
        await expect(triggerFulfillment('pay_1', { ...validMeta, print_file_url: 'http://evil.com/file.pdf' }))
            .rejects.toThrow(/https/);
    });

    it('print_file_url manquant → throw', async () => {
        const { print_file_url: _, ...meta } = validMeta;
        await expect(triggerFulfillment('pay_1', meta)).rejects.toThrow(/print_file_url/);
    });

    it('tous champs valides → appelle PrintfulProvider.createOrder', async () => {
        await triggerFulfillment('pay_1', validMeta);
        expect(mockPrintfulCreateOrder).toHaveBeenCalledTimes(1);
    });

    it('docRef préfixé INKGATE-{paymentId}', async () => {
        await triggerFulfillment('pay_xyz', validMeta);
        const externalId = mockPrintfulCreateOrder.mock.calls[0][0] as string;
        expect(externalId).toBe('INKGATE-pay_xyz');
    });

    it('retourne { fulfiller: printful, externalOrderId: String(id) }', async () => {
        const result = await triggerFulfillment('pay_1', validMeta);
        expect(result['fulfiller']).toBe('printful');
        expect(result['externalOrderId']).toBe('999');
    });
});

describe('triggerFulfillment — download', () => {
    it('file_id manquant → throw', async () => {
        await expect(triggerFulfillment('pay_1', { fulfiller: 'download' }))
            .rejects.toThrow(/file_id/);
    });

    it('file_id présent → retourne { fulfiller: download, fileId }', async () => {
        const result = await triggerFulfillment('pay_1', { fulfiller: 'download', file_id: 'uuid-file-1' });
        expect(result).toEqual({ fulfiller: 'download', fileId: 'uuid-file-1' });
    });

    it('download → aucun provider HTTP appelé', async () => {
        await triggerFulfillment('pay_1', { fulfiller: 'download', file_id: 'uuid-file-1' });
        expect(mockBookvaultCreateOrder).not.toHaveBeenCalled();
        expect(mockPrintfulCreateOrder).not.toHaveBeenCalled();
    });
});
