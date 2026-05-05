import { randomUUID } from 'node:crypto';

const mockFirst = jest.fn();
const mockUpdate = jest.fn().mockResolvedValue(1);
const mockInsert = jest.fn().mockResolvedValue([1]);
const mockWhere = jest.fn(() => ({ first: mockFirst, update: mockUpdate }));
const mockFnNow = jest.fn().mockReturnValue('NOW()');
const mockDb = Object.assign(
    jest.fn(() => ({ where: mockWhere, insert: mockInsert })),
    { fn: { now: mockFnNow } },
);

jest.mock('../../lib/db', () => ({ db: mockDb }));
jest.mock('node:crypto', () => ({ randomUUID: jest.fn() }));

import {
    createOrder,
    updateStatus,
    setExternalOrderId,
    getByPaymentId,
    getByExternalOrderId,
    updateStatusByExternalId,
} from '../order-repo';

const mockedUUID = jest.mocked(randomUUID);

beforeEach(() => {
    jest.clearAllMocks();
});

describe('createOrder', () => {
    it('inserts row and returns generated id', async () => {
        mockedUUID.mockReturnValue('uuid-test-1234' as ReturnType<typeof randomUUID>);
        const id = await createOrder({
            paymentId: 'cs_test_abc',
            paymentProvider: 'stripe',
            fulfillmentProvider: 'printful',
            amountEurCents: 2500,
            email: 'test@example.com',
            metadata: { product_title: 'Poster' },
        });
        expect(id).toBe('uuid-test-1234');
        expect(mockDb).toHaveBeenCalledWith('platform_orders');
        expect(mockInsert).toHaveBeenCalledWith({
            id: 'uuid-test-1234',
            payment_id: 'cs_test_abc',
            payment_provider: 'stripe',
            fulfillment_provider: 'printful',
            amount_eur_cents: 2500,
            email: 'test@example.com',
            metadata: JSON.stringify({ product_title: 'Poster' }),
        });
    });
});

describe('updateStatus', () => {
    it('updates status by payment_id', async () => {
        await updateStatus('cs_test_abc', 'fulfillment_sent');
        expect(mockWhere).toHaveBeenCalledWith({ payment_id: 'cs_test_abc' });
        expect(mockUpdate).toHaveBeenCalledWith({ status: 'fulfillment_sent', updated_at: 'NOW()' });
    });
});

describe('setExternalOrderId', () => {
    it('updates external_order_id by payment_id', async () => {
        await setExternalOrderId('cs_test_abc', '99999');
        expect(mockWhere).toHaveBeenCalledWith({ payment_id: 'cs_test_abc' });
        expect(mockUpdate).toHaveBeenCalledWith({ external_order_id: '99999', updated_at: 'NOW()' });
    });
});

describe('getByPaymentId', () => {
    it('returns row when found', async () => {
        const row = { id: 'uuid-1', payment_id: 'cs_test_abc', status: 'paid' };
        mockFirst.mockResolvedValue(row);
        const result = await getByPaymentId('cs_test_abc');
        expect(result).toEqual(row);
        expect(mockWhere).toHaveBeenCalledWith({ payment_id: 'cs_test_abc' });
    });

    it('returns null when not found', async () => {
        mockFirst.mockResolvedValue(undefined);
        const result = await getByPaymentId('cs_missing');
        expect(result).toBeNull();
    });
});

describe('getByExternalOrderId', () => {
    it('returns row when found', async () => {
        const row = { id: 'uuid-2', external_order_id: '12345', fulfillment_provider: 'printful' };
        mockFirst.mockResolvedValue(row);
        const result = await getByExternalOrderId('printful', '12345');
        expect(result).toEqual(row);
        expect(mockWhere).toHaveBeenCalledWith({ fulfillment_provider: 'printful', external_order_id: '12345' });
    });

    it('returns null when not found', async () => {
        mockFirst.mockResolvedValue(undefined);
        const result = await getByExternalOrderId('bookvault', '99999');
        expect(result).toBeNull();
    });
});

describe('updateStatusByExternalId', () => {
    it('updates status by fulfillment_provider + external_order_id', async () => {
        await updateStatusByExternalId('printful', '12345', 'shipped');
        expect(mockWhere).toHaveBeenCalledWith({ fulfillment_provider: 'printful', external_order_id: '12345' });
        expect(mockUpdate).toHaveBeenCalledWith({ status: 'shipped', updated_at: 'NOW()' });
    });

    it('updates to failed status', async () => {
        await updateStatusByExternalId('printful', '12345', 'failed');
        expect(mockUpdate).toHaveBeenCalledWith({ status: 'failed', updated_at: 'NOW()' });
    });

    it('updates to canceled status', async () => {
        await updateStatusByExternalId('bookvault', '67890', 'canceled');
        expect(mockWhere).toHaveBeenCalledWith({ fulfillment_provider: 'bookvault', external_order_id: '67890' });
        expect(mockUpdate).toHaveBeenCalledWith({ status: 'canceled', updated_at: 'NOW()' });
    });
});
