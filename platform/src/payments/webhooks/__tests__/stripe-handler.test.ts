import { handleStripeWebhook } from '../stripe-handler';
import type Stripe from 'stripe';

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

function makeEvent(type: string, data: object = {}, id = 'evt_test_1'): Stripe.Event {
    return { id, type, data: { object: data } } as unknown as Stripe.Event;
}

beforeEach(() => {
    jest.clearAllMocks();
    mockClaimEvent.mockResolvedValue(true);
    mockEnqueue.mockResolvedValue({ externalOrderId: 'INKGATE-ext-1' });
    process.env.STRIPE_PRICE_LECTEUR = 'price_lecteur_test';
    process.env.STRIPE_PRICE_INTIME = 'price_intime_test';
    process.env.STRIPE_PRICE_COLLECTOR = 'price_collector_test';
});

afterEach(() => {
    delete process.env.STRIPE_PRICE_LECTEUR;
    delete process.env.STRIPE_PRICE_INTIME;
    delete process.env.STRIPE_PRICE_COLLECTOR;
});

describe('handleStripeWebhook — routing', () => {
    it('event type inconnu → { unhandled: true }, claimEvent jamais appelé', async () => {
        const result = await handleStripeWebhook(makeEvent('payment_intent.created'));
        expect(result).toMatchObject({ unhandled: true, type: 'payment_intent.created' });
        expect(mockClaimEvent).not.toHaveBeenCalled();
    });
});

describe('handleStripeWebhook — dedup (nouveau comportement : handler avant claim)', () => {
    it('claimEvent false après handler → { skipped: true }, enqueue a quand même été appelé', async () => {
        mockClaimEvent.mockResolvedValue(false);
        const session = { id: 'cs_1', mode: 'payment', metadata: { fulfiller: 'download', file_id: 'f1' } };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session, 'evt_1'));
        expect(result).toMatchObject({ skipped: true, eventId: 'evt_1' });
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
    });
});

describe('handleStripeWebhook — checkout.session.completed mode=payment', () => {
    it('mode=payment → appelle enqueue(session.id, meta)', async () => {
        const meta = { fulfiller: 'bookvault', isbn: '978-x' };
        const session = { id: 'cs_1', mode: 'payment', metadata: meta };
        await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockEnqueue).toHaveBeenCalledWith('cs_1', meta);
    });

    it('mode=payment → appelle updateStatus(session.id, fulfillment_sent)', async () => {
        const session = { id: 'cs_2', mode: 'payment', metadata: {} };
        await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockUpdateStatus).toHaveBeenCalledWith('cs_2', 'fulfillment_sent');
    });

    it('mode=payment + externalOrderId dans fulfillResult → appelle setExternalOrderId', async () => {
        mockEnqueue.mockResolvedValue({ externalOrderId: 'EXT-999' });
        const session = { id: 'cs_3', mode: 'payment', metadata: {} };
        await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockSetExternalOrderId).toHaveBeenCalledWith('cs_3', 'EXT-999');
    });

    it('mode=payment + pas externalOrderId → setExternalOrderId jamais appelé', async () => {
        mockEnqueue.mockResolvedValue({ fulfiller: 'download' });
        const session = { id: 'cs_4', mode: 'payment', metadata: {} };
        await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockSetExternalOrderId).not.toHaveBeenCalled();
    });

    it('mode=payment → retourne { processed: true, flow: purchase }', async () => {
        const session = { id: 'cs_5', mode: 'payment', metadata: {} };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(result).toMatchObject({ processed: true, flow: 'purchase', sessionId: 'cs_5' });
    });

    it('updateStatus throw → résultat toujours processed: true (best-effort)', async () => {
        mockUpdateStatus.mockRejectedValue(new Error('DB down'));
        const session = { id: 'cs_7', mode: 'payment', metadata: {} };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(result).toMatchObject({ processed: true });
    });
});

describe('handleStripeWebhook — checkout.session.completed mode=subscription', () => {
    it('metadata valide → updateGhostMemberTier + invalidate cache + processed: true', async () => {
        const session = {
            id: 'cs_sub_1', mode: 'subscription',
            metadata: { ghost_member_id: 'gm_1', tier: 'lecteur' },
        };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockUpdateGhostMemberTier).toHaveBeenCalledWith('gm_1', 'lecteur');
        expect(mockInvalidateMemberTierCache).toHaveBeenCalledWith('gm_1');
        expect(result).toMatchObject({ processed: true, flow: 'subscription', tier: 'lecteur' });
    });

    it('metadata vide → processed: false, pas de ghost update', async () => {
        const session = { id: 'cs_sub_2', mode: 'subscription', metadata: {} };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false, flow: 'subscription' });
    });

    it('tier invalide (pas dans TIERS) → processed: false', async () => {
        const session = {
            id: 'cs_sub_3', mode: 'subscription',
            metadata: { ghost_member_id: 'gm_1', tier: 'admin' },
        };
        const result = await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false });
    });

    it('mode=subscription → enqueue jamais appelé', async () => {
        const session = { id: 'cs_sub_4', mode: 'subscription', metadata: {} };
        await handleStripeWebhook(makeEvent('checkout.session.completed', session));
        expect(mockEnqueue).not.toHaveBeenCalled();
    });
});

describe('handleStripeWebhook — customer.subscription.updated', () => {
    it('ghost_member_id + priceId connu → tier mis à jour, cache invalidé', async () => {
        const sub = {
            id: 'sub_1', status: 'active',
            metadata: { ghost_member_id: 'gm_2' },
            items: { data: [{ price: { id: 'price_intime_test' } }] },
        };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.updated', sub));
        expect(mockUpdateGhostMemberTier).toHaveBeenCalledWith('gm_2', 'intime');
        expect(mockInvalidateMemberTierCache).toHaveBeenCalledWith('gm_2');
        expect(result).toMatchObject({ processed: true, type: 'subscription.updated', tier: 'intime' });
    });

    it('ghost_member_id absent → processed: false, pas de ghost update', async () => {
        const sub = {
            id: 'sub_2', status: 'active',
            metadata: {},
            items: { data: [{ price: { id: 'price_lecteur_test' } }] },
        };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.updated', sub));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false });
    });

    it('priceId inconnu → processed: false', async () => {
        const sub = {
            id: 'sub_3', status: 'active',
            metadata: { ghost_member_id: 'gm_3' },
            items: { data: [{ price: { id: 'price_unknown' } }] },
        };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.updated', sub));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false });
    });
});

describe('handleStripeWebhook — customer.subscription.deleted', () => {
    it('ghost_member_id présent → downgrade free, cache invalidé', async () => {
        const sub = {
            id: 'sub_del_1',
            metadata: { ghost_member_id: 'gm_4' },
            customer: 'cus_1',
        };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.deleted', sub));
        expect(mockUpdateGhostMemberTier).toHaveBeenCalledWith('gm_4', 'free');
        expect(mockInvalidateMemberTierCache).toHaveBeenCalledWith('gm_4');
        expect(result).toMatchObject({ processed: true, type: 'subscription.deleted' });
    });

    it('metadata.email présent → sendEmail appelé', async () => {
        const sub = {
            id: 'sub_del_2',
            metadata: { ghost_member_id: 'gm_5', email: 'user@example.com' },
            customer: 'cus_1',
        };
        await handleStripeWebhook(makeEvent('customer.subscription.deleted', sub));
        expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
            to: { email: 'user@example.com' },
        }));
    });

    it('metadata.email absent → sendEmail pas appelé', async () => {
        const sub = {
            id: 'sub_del_3',
            metadata: { ghost_member_id: 'gm_6' },
            customer: 'cus_1',
        };
        await handleStripeWebhook(makeEvent('customer.subscription.deleted', sub));
        expect(mockSendEmail).not.toHaveBeenCalled();
    });

    it('ghost_member_id absent → processed: false, pas de downgrade', async () => {
        const sub = { id: 'sub_del_4', metadata: {}, customer: 'cus_1' };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.deleted', sub));
        expect(mockUpdateGhostMemberTier).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: false });
    });

    it('sendEmail throw → résultat toujours processed: true (best-effort)', async () => {
        mockSendEmail.mockRejectedValue(new Error('SMTP down'));
        const sub = {
            id: 'sub_del_5',
            metadata: { ghost_member_id: 'gm_7', email: 'user@example.com' },
            customer: 'cus_2',
        };
        const result = await handleStripeWebhook(makeEvent('customer.subscription.deleted', sub));
        expect(result).toMatchObject({ processed: true });
    });
});

describe('handleStripeWebhook — invoice.payment_failed', () => {
    it('customer_email présent → sendEmail appelé', async () => {
        const invoice = { id: 'in_1', customer_email: 'pay@example.com' };
        await handleStripeWebhook(makeEvent('invoice.payment_failed', invoice));
        expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
            to: { email: 'pay@example.com' },
        }));
        expect(await handleStripeWebhook(makeEvent('invoice.payment_failed', invoice))).toMatchObject({
            processed: true, type: 'payment.failed',
        });
    });

    it('customer_email null → sendEmail pas appelé', async () => {
        const invoice = { id: 'in_2', customer_email: null };
        const result = await handleStripeWebhook(makeEvent('invoice.payment_failed', invoice));
        expect(mockSendEmail).not.toHaveBeenCalled();
        expect(result).toMatchObject({ processed: true, type: 'payment.failed' });
    });
});
