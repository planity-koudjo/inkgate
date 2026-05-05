import { handleBookvaultWebhook } from '../bookvault';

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
import { sendEmail } from '../../../lib/email';
const mockSendEmail = jest.mocked(sendEmail);

jest.mock('../emails', () => ({
    buildShipmentEmail: jest.fn().mockReturnValue('<html/>'),
    buildOrderFailedAlertEmail: jest.fn().mockReturnValue('<html/>'),
}));

function makePayload(overrides: object = {}) {
    return {
        PodRef: 1001,
        DocRef: 'DOC-001',
        Status: 'Sent to Print',
        ...overrides,
    };
}

describe('handleBookvaultWebhook', () => {
    beforeEach(() => {
        mockClaimEvent.mockResolvedValue(true);
        mockSendEmail.mockClear();
        delete process.env.ADMIN_ALERT_EMAIL;
    });

    describe('dedup', () => {
        it('dedup key is PodRef:Status — each status transition is distinct', async () => {
            await handleBookvaultWebhook(makePayload({ Status: 'Sent to Print' }));
            expect(mockClaimEvent).toHaveBeenCalledWith('bv:1001:Sent to Print');
        });

        it('same PodRef, different Status → both processed (no dedup collision)', async () => {
            await handleBookvaultWebhook(makePayload({ Status: 'Sent to Print' }));
            await handleBookvaultWebhook(makePayload({ Status: 'Dispatched' }));
            expect(mockClaimEvent).toHaveBeenCalledWith('bv:1001:Sent to Print');
            expect(mockClaimEvent).toHaveBeenCalledWith('bv:1001:Dispatched');
            expect(mockClaimEvent).toHaveBeenCalledTimes(2);
        });

        it('same PodRef + same Status → skipped on second call (claim returns false)', async () => {
            await handleBookvaultWebhook(makePayload({ Status: 'Dispatched' }));
            mockClaimEvent.mockResolvedValue(false);
            const result = await handleBookvaultWebhook(makePayload({ Status: 'Dispatched' }));
            expect(result).toMatchObject({ skipped: true, podRef: 1001 });
            expect(mockClaimEvent).toHaveBeenCalledTimes(2);
        });
    });

    describe('Dispatched status', () => {
        it('Dispatched with tracking → processed', async () => {
            const result = await handleBookvaultWebhook(makePayload({
                Status: 'Dispatched',
                Tracking: { TrackingNumber: 'TRACK123', CombinedURL: 'http://track', ServName: 'DPD', Tracked: true },
            }));
            expect(result).toMatchObject({ processed: true, podRef: 1001, status: 'Dispatched' });
        });

        it('Dispatched without tracking → processed (tracking optional)', async () => {
            const result = await handleBookvaultWebhook(makePayload({ Status: 'Dispatched' }));
            expect(result).toMatchObject({ processed: true, status: 'Dispatched' });
        });
    });

    describe('other statuses', () => {
        it('Sent to Print → processed', async () => {
            const result = await handleBookvaultWebhook(makePayload({ Status: 'Sent to Print' }));
            expect(result).toMatchObject({ processed: true, podRef: 1001, status: 'Sent to Print' });
        });

        it('unknown status → processed (logged, not rejected)', async () => {
            const result = await handleBookvaultWebhook(makePayload({ Status: 'Pending' }));
            expect(result).toMatchObject({ processed: true, status: 'Pending' });
        });
    });

    describe('alert statuses', () => {
        it('Failed + ADMIN_ALERT_EMAIL → sends alert email', async () => {
            process.env.ADMIN_ALERT_EMAIL = 'admin@inkgate.fr';
            await handleBookvaultWebhook(makePayload({ Status: 'Failed' }));
            expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
                to: { email: 'admin@inkgate.fr' },
                subject: expect.stringContaining('Failed'),
            }));
        });

        it('Cancelled + ADMIN_ALERT_EMAIL → sends alert email', async () => {
            process.env.ADMIN_ALERT_EMAIL = 'admin@inkgate.fr';
            await handleBookvaultWebhook(makePayload({ Status: 'Cancelled' }));
            expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
                to: { email: 'admin@inkgate.fr' },
            }));
        });

        it('Failed without ADMIN_ALERT_EMAIL → no email sent', async () => {
            await handleBookvaultWebhook(makePayload({ Status: 'Failed' }));
            expect(mockSendEmail).not.toHaveBeenCalled();
        });

        it('Sent to Print → no alert sent', async () => {
            process.env.ADMIN_ALERT_EMAIL = 'admin@inkgate.fr';
            await handleBookvaultWebhook(makePayload({ Status: 'Sent to Print' }));
            expect(mockSendEmail).not.toHaveBeenCalled();
        });
    });

    describe('return shape', () => {
        it('processed result contains podRef and status', async () => {
            const result = await handleBookvaultWebhook(makePayload({ PodRef: 9999, Status: 'Dispatched' }));
            expect(result).toEqual({ processed: true, podRef: 9999, status: 'Dispatched' });
        });

        it('skipped result contains podRef', async () => {
            mockClaimEvent.mockResolvedValue(false);
            const result = await handleBookvaultWebhook(makePayload({ PodRef: 9999 }));
            expect(result).toEqual({ skipped: true, podRef: 9999 });
        });
    });
});
