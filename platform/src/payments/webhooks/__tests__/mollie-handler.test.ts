import { handleMollieWebhook } from '../mollie-handler';
import { SequenceType } from '@mollie/api-client';
import type { Payment } from '@mollie/api-client';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('../../../lib/dedup');
jest.mock('../../../lib/fulfillment-queue');
jest.mock('../../../purchases/order-repo', () => ({
    updateStatus: jest.fn().mockResolvedValue(undefined),
    setExternalOrderId: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../lib/ghost-client', () => ({
    updateGhostMemberTier: jest.fn().mockResolvedValue(undefined),
    invalidateMemberTierCache: jest.fn(),
}));
jest.mock('../../../lib/email', () => ({
    sendEmail: jest.fn().mockResolvedValue(undefined),
}));

import { claimEvent } from '../../../lib/dedup';
import { enqueue } from '../../../lib/fulfillment-queue';
import { updateStatus, setExternalOrderId } from '../../../purchases/order-repo';
import { updateGhostMemberTier, invalidateMemberTierCache } from '../../../lib/ghost-client';
import { sendEmail } from '../../../lib/email';

const mockClaimEvent = jest.mocked(claimEvent);
const mockEnqueue = jest.mocked(enqueue);
const mockUpdateStatus = jest.mocked(updateStatus);
const mockSetExternalOrderId = jest.mocked(setExternalOrderId);
const mockUpdateGhostMemberTier = jest.mocked(updateGhostMemberTier);
const mockInvalidateMemberTierCache = jest.mocked(invalidateMemberTierCache);
const mockSendEmail = jest.mocked(sendEmail);

function makePayment(status: string, sequenceType = SequenceType.oneoff, meta: object = {}): Payment {
    return {
        id: `tr_test_1`,
        status,
        sequenceType,
        metadata: meta,
    } as unknown as Payment;
}

const SUB_META = { member_id: 'gm_1', tier: 'lecteur', member_email: 'user@example.com' };

beforeEach(() => {
    jest.clearAllMocks();
    mockClaimEvent.mockResolvedValue(true);
    mockEnqueue.mockResolvedValue({ externalOrderId: 'INKGATE-ext-1' });
});

describe('handleMollieWebhook — routing', () => {
    it('statut inconnu → { unhandled: true }, claimEvent jamais appelé', async () => {
        const result = await handleMollieWebhook(makePayment('open'));
        expect(result).toMatchObject({ unhandled: true, status: 'open' });
        expect(mockClaimEvent).not.toHaveBeenCalled();
    });
});

describe('handleMollieWebhook — dedup (handler avant claim)', () => {
    it('claimEvent false après handler → { skipped: true }, enqueue a quand même été appelé', async () => {
        mockClaimEvent.mockResolvedValue(false);
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.oneoff));
        expect(result).toMatchObject({ skipped: true, paymentId: 'tr_test_1' });
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
    });
});

describe('handleMollieWebhook — paid oneoff (purchase)', () => {
    it('paid + oneoff → appelle enqueue', async () => {
        const meta = { fulfiller: 'printful' };
        await handleMollieWebhook(makePayment('paid', SequenceType.oneoff, meta));
        expect(mockEnqueue).toHaveBeenCalledWith('tr_test_1', meta);
    });

    it('paid + oneoff → appelle updateStatus(id, fulfillment_sent)', async () => {
        await handleMollieWebhook(makePayment('paid', SequenceType.oneoff));
        expect(mockUpdateStatus).toHaveBeenCalledWith('tr_test_1', 'fulfillment_sent');
    });

    it('paid + oneoff + externalOrderId → appelle setExternalOrderId', async () => {
        mockEnqueue.mockResolvedValue({ externalOrderId: 'EXT-42' });
        await handleMollieWebhook(makePayment('paid', SequenceType.oneoff));
        expect(mockSetExternalOrderId).toHaveBeenCalledWith('tr_test_1', 'EXT-42');
    });

    it('paid + oneoff + pas externalOrderId → setExternalOrderId jamais appelé', async () => {
        mockEnqueue.mockResolvedValue({ fulfiller: 'download' });
        await handleMollieWebhook(makePayment('paid', SequenceType.oneoff));
        expect(mockSetExternalOrderId).not.toHaveBeenCalled();
    });

    it('paid + oneoff → { processed: true, flow: purchase }', async () => {
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.oneoff));
        expect(result).toMatchObject({ processed: true, flow: 'purchase', paymentId: 'tr_test_1' });
    });
});

describe('handleMollieWebhook — paid subscription (first/recurring)', () => {
    it('metadata valide → updateGhostMemberTier + cache invalidé + processed: true', async () => {
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.first, SUB_META));
        expect(mockUpdateGhostMemberTier).toHaveBeenCalledWith('gm_1', 'lecteur');
        expect(mockInvalidateMemberTierCache).toHaveBeenCalledWith('gm_1');
        expect(result).toMatchObject({ processed: true, flow: 'subscription', tier: 'lecteur' });
    });

    it('recurring + metadata valide → même comportement que first', async () => {
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.recurring, SUB_META));
        expect(mockUpdateGhostMemberTier).toHaveBeenCalledWith('gm_1', 'lecteur');
        expect(result).toMatchObject({ processed: true, flow: 'subscription' });
    });

    it('metadata vide → processed: false, pas de ghost update', async () => {
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.recurring));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false, flow: 'subscription' });
    });

    it('tier invalide → processed: false', async () => {
        const result = await handleMollieWebhook(makePayment('paid', SequenceType.first, {
            member_id: 'gm_2', tier: 'admin', member_email: 'x@y.com',
        }));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false });
    });

    it('paid + non-oneoff → enqueue jamais appelé', async () => {
        await handleMollieWebhook(makePayment('paid', SequenceType.recurring, SUB_META));
        expect(mockEnqueue).not.toHaveBeenCalled();
    });
});

describe('handleMollieWebhook — statuts échec', () => {
    it('failed → { processed: true, type: failed }', async () => {
        const result = await handleMollieWebhook(makePayment('failed'));
        expect(result).toMatchObject({ processed: true, type: 'failed' });
    });

    it('canceled → { processed: true, type: canceled }', async () => {
        const result = await handleMollieWebhook(makePayment('canceled'));
        expect(result).toMatchObject({ processed: true, type: 'canceled' });
    });

    it('expired → { processed: true, type: expired }', async () => {
        const result = await handleMollieWebhook(makePayment('expired'));
        expect(result).toMatchObject({ processed: true, type: 'expired' });
    });

    it('failed subscription avec email → sendEmail appelé', async () => {
        await handleMollieWebhook(makePayment('failed', SequenceType.recurring, SUB_META));
        expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
            to: { email: 'user@example.com' },
        }));
    });

    it('failed oneoff → sendEmail pas appelé', async () => {
        await handleMollieWebhook(makePayment('failed', SequenceType.oneoff, SUB_META));
        expect(mockSendEmail).not.toHaveBeenCalled();
    });

    it('failed subscription sans email → sendEmail pas appelé', async () => {
        await handleMollieWebhook(makePayment('failed', SequenceType.recurring, { member_id: 'gm_3' }));
        expect(mockSendEmail).not.toHaveBeenCalled();
    });

    it('sendEmail throw → résultat toujours processed: true (best-effort)', async () => {
        mockSendEmail.mockRejectedValue(new Error('SMTP down'));
        const result = await handleMollieWebhook(makePayment('failed', SequenceType.recurring, SUB_META));
        expect(result).toMatchObject({ processed: true });
    });
});
