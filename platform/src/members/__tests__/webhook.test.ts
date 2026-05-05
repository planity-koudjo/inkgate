import { createHmac } from 'node:crypto';
import request from 'supertest';
import express from 'express';
import ghostWebhookRouter from '../ghost-webhook';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock('../pseudo-repo');
jest.mock('../../lib/ghost-client', () => ({
    invalidateMemberTierCache: jest.fn(),
}));

import * as pseudoRepo from '../pseudo-repo';
import { invalidateMemberTierCache } from '../../lib/ghost-client';

const mockedRepo = jest.mocked(pseudoRepo);
const mockInvalidate = jest.mocked(invalidateMemberTierCache);

const SECRET = 'test-webhook-secret-32-chars-xxxx';

const app = express();
app.use('/webhooks/ghost', ghostWebhookRouter);

function sign(body: string): string {
    const ts = Math.floor(Date.now() / 1000).toString();
    const sig = createHmac('sha256', SECRET).update(`${body}${ts}`).digest('hex');
    return `sha256=${sig}, t=${ts}`;
}

const MEMBER_DELETED_BODY = JSON.stringify({ member: { current: { id: 'member_abc123' } } });

describe('POST /webhooks/ghost', () => {
    beforeEach(() => {
        process.env.GHOST_WEBHOOK_SECRET = SECRET;
    });

    afterEach(() => {
        delete process.env.GHOST_WEBHOOK_SECRET;
    });

    it('secret not configured → 401', async () => {
        delete process.env.GHOST_WEBHOOK_SECRET;
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .send(MEMBER_DELETED_BODY);
        expect(res.status).toBe(401);
    });

    it('missing signature header → 401', async () => {
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .send(MEMBER_DELETED_BODY);
        expect(res.status).toBe(401);
    });

    it('invalid signature (wrong length) → 401', async () => {
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', 'sha256=badhex, t=12345')
            .send(MEMBER_DELETED_BODY);
        expect(res.status).toBe(401);
    });

    it('invalid signature (correct length, wrong value) → 401', async () => {
        const wrongSig = 'a'.repeat(64);
        const ts = Math.floor(Date.now() / 1000).toString();
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', `sha256=${wrongSig}, t=${ts}`)
            .send(MEMBER_DELETED_BODY);
        expect(res.status).toBe(401);
    });

    it('valid signature, member.deleted → 200, pseudo deleted', async () => {
        mockedRepo.deleteByMemberId.mockResolvedValue(undefined);

        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .set('X-Ghost-Event', 'member.deleted')
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
        expect(mockedRepo.deleteByMemberId).toHaveBeenCalledWith('member_abc123');
    });

    it('valid signature, no member id → 200, no delete', async () => {
        const body = JSON.stringify({ member: { current: {} } });

        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(body))
            .set('X-Ghost-Event', 'member.deleted')
            .send(body);

        expect(res.status).toBe(200);
        expect(mockedRepo.deleteByMemberId).not.toHaveBeenCalled();
    });

    it('invalid JSON body → 400', async () => {
        const body = 'not-json';
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(body))
            .set('X-Ghost-Event', 'member.deleted')
            .send(body);
        expect(res.status).toBe(400);
    });

    it('deleteByMemberId throws → still 200 (best-effort)', async () => {
        mockedRepo.deleteByMemberId.mockRejectedValue(new Error('DB down'));

        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .set('X-Ghost-Event', 'member.deleted')
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
    });

    it('member.updated → 200, cache invalidé, pas de delete pseudo', async () => {
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .set('X-Ghost-Event', 'member.updated')
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
        expect(mockInvalidate).toHaveBeenCalledWith('member_abc123');
        expect(mockedRepo.deleteByMemberId).not.toHaveBeenCalled();
    });

    it('member.updated sans memberId → 200, pas d\'invalidation', async () => {
        const body = JSON.stringify({ member: { current: {} } });
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(body))
            .set('X-Ghost-Event', 'member.updated')
            .send(body);

        expect(res.status).toBe(200);
        expect(mockInvalidate).not.toHaveBeenCalled();
    });

    it('member.deleted → cache invalidé ET pseudo supprimé', async () => {
        mockedRepo.deleteByMemberId.mockResolvedValue(undefined);
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .set('X-Ghost-Event', 'member.deleted')
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(mockInvalidate).toHaveBeenCalledWith('member_abc123');
        expect(mockedRepo.deleteByMemberId).toHaveBeenCalledWith('member_abc123');
    });

    it('missing X-Ghost-Event → 200, ignored, no delete', async () => {
        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ ok: true, ignored: true });
        expect(mockedRepo.deleteByMemberId).not.toHaveBeenCalled();
    });

    describe('replay attack protection', () => {
        function signWithTs(body: string, ts: string): string {
            const sig = createHmac('sha256', SECRET).update(`${body}${ts}`).digest('hex');
            return `sha256=${sig}, t=${ts}`;
        }

        it('timestamp > 300s in the past → 401', async () => {
            const oldTs = (Math.floor(Date.now() / 1000) - 301).toString();
            const res = await request(app)
                .post('/webhooks/ghost')
                .set('Content-Type', 'application/json')
                .set('X-Ghost-Signature', signWithTs(MEMBER_DELETED_BODY, oldTs))
                .send(MEMBER_DELETED_BODY);
            expect(res.status).toBe(401);
        });

        it('timestamp > 300s in the future → 401', async () => {
            const futureTs = (Math.floor(Date.now() / 1000) + 301).toString();
            const res = await request(app)
                .post('/webhooks/ghost')
                .set('Content-Type', 'application/json')
                .set('X-Ghost-Signature', signWithTs(MEMBER_DELETED_BODY, futureTs))
                .send(MEMBER_DELETED_BODY);
            expect(res.status).toBe(401);
        });

        it('malformed timestamp (NaN) → 401', async () => {
            const res = await request(app)
                .post('/webhooks/ghost')
                .set('Content-Type', 'application/json')
                .set('X-Ghost-Signature', signWithTs(MEMBER_DELETED_BODY, 'not-a-number'))
                .send(MEMBER_DELETED_BODY);
            expect(res.status).toBe(401);
        });

        it('within 300s window → 200', async () => {
            mockedRepo.deleteByMemberId.mockResolvedValue(undefined);
            const ts = (Math.floor(Date.now() / 1000) - 299).toString();
            const res = await request(app)
                .post('/webhooks/ghost')
                .set('Content-Type', 'application/json')
                .set('X-Ghost-Signature', signWithTs(MEMBER_DELETED_BODY, ts))
                .send(MEMBER_DELETED_BODY);
            expect(res.status).toBe(200);
        });
    });
});
