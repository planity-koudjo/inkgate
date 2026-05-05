import { handlePrintfulWebhook } from '../printful';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('../../../lib/dedup');
import { claimEvent } from '../../../lib/dedup';
const mockClaimEvent = jest.mocked(claimEvent);

jest.mock('../../order-repo', () => ({
    updateStatusByExternalId: jest.fn().mockResolvedValue(undefined),
    getByExternalOrderId: jest.fn().mockResolvedValue(null),
}));

jest.mock('../../../lib/email', () => ({
    sendEmail: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../emails', () => ({
    buildShipmentEmail: jest.fn().mockReturnValue('<html/>'),
}));

function makePayload(overrides: object = {}) {
    return {
        type: 'package_shipped',
        store: 1,
        created: Date.now(),
        retries: 0,
        data: {
            shipment: { id: 10, carrier: 'UPS', tracking_number: 'TRACK1', tracking_url: 'http://track' },
            order: { id: 20, external_id: 'ext-1', status: 'fulfilled' },
        },
        ...overrides,
    };
}

describe('handlePrintfulWebhook', () => {
    beforeEach(() => {
        mockClaimEvent.mockResolvedValue(true);
    });

    describe('dedup', () => {
        it('package_shipped: dedup key uses shipment.id (split-order safety)', async () => {
            await handlePrintfulWebhook(makePayload({ type: 'package_shipped' }));
            expect(mockClaimEvent).toHaveBeenCalledWith('pf:package_shipped:10');
        });

        it('shipment_sent: dedup key uses shipment.id', async () => {
            await handlePrintfulWebhook(makePayload({ type: 'shipment_sent' }));
            expect(mockClaimEvent).toHaveBeenCalledWith('pf:shipment_sent:10');
        });

        it('split order: two shipments on same order → both processed (different shipment.id)', async () => {
            const order = { id: 20, external_id: 'ext-1', status: 'fulfilled' };

            const p1 = makePayload({ data: { shipment: { id: 10, carrier: 'UPS', tracking_number: 'T1', tracking_url: '' }, order } });
            const p2 = makePayload({ data: { shipment: { id: 11, carrier: 'DHL', tracking_number: 'T2', tracking_url: '' }, order } });

            await handlePrintfulWebhook(p1);
            await handlePrintfulWebhook(p2);

            expect(mockClaimEvent).toHaveBeenCalledWith('pf:package_shipped:10');
            expect(mockClaimEvent).toHaveBeenCalledWith('pf:package_shipped:11');
            expect(mockClaimEvent).toHaveBeenCalledTimes(2);
        });

        it('order_failed: dedup key uses order.id', async () => {
            await handlePrintfulWebhook(makePayload({ type: 'order_failed' }));
            expect(mockClaimEvent).toHaveBeenCalledWith('pf:order_failed:20');
        });

        it('already claimed → skipped', async () => {
            mockClaimEvent.mockResolvedValue(false);
            const result = await handlePrintfulWebhook(makePayload());
            expect(result).toMatchObject({ skipped: true });
            expect(mockClaimEvent).toHaveBeenCalledTimes(1);
        });
    });

    describe('missing id guard', () => {
        it('shipment event with no ids → skipped + warn, no claimEvent', async () => {
            const payload = makePayload({ type: 'package_shipped', data: {} });
            const result = await handlePrintfulWebhook(payload);
            expect(result).toMatchObject({ skipped: true, reason: 'missing_id' });
            expect(mockClaimEvent).not.toHaveBeenCalled();
        });

        it('shipment event: falls back to order.id when shipment missing', async () => {
            const payload = makePayload({
                type: 'package_shipped',
                data: { order: { id: 20, external_id: 'ext-1', status: 'fulfilled' } },
            });
            const result = await handlePrintfulWebhook(payload);
            expect(result).toMatchObject({ processed: true });
            expect(mockClaimEvent).toHaveBeenCalledWith('pf:package_shipped:20');
        });
    });

    describe('event types', () => {
        it('package_shipped → processed', async () => {
            const result = await handlePrintfulWebhook(makePayload({ type: 'package_shipped' }));
            expect(result).toMatchObject({ processed: true, type: 'package_shipped' });
        });

        it('shipment_sent → processed', async () => {
            const result = await handlePrintfulWebhook(makePayload({ type: 'shipment_sent' }));
            expect(result).toMatchObject({ processed: true, type: 'shipment_sent' });
        });

        it('order_failed → processed', async () => {
            const result = await handlePrintfulWebhook(makePayload({ type: 'order_failed' }));
            expect(result).toMatchObject({ processed: true, type: 'order_failed' });
        });

        it('order_canceled → processed', async () => {
            const result = await handlePrintfulWebhook(makePayload({ type: 'order_canceled' }));
            expect(result).toMatchObject({ processed: true, type: 'order_canceled' });
        });

        it('unknown type → unhandled', async () => {
            const result = await handlePrintfulWebhook(makePayload({ type: 'order_held' }));
            expect(result).toMatchObject({ unhandled: true, type: 'order_held' });
        });
    });
});
