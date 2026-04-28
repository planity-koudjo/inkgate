import { createHmac } from 'node:crypto';
import request from 'supertest';
import express from 'express';
import ghostWebhookRouter from '../ghost-webhook';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock('../pseudo-repo');

import * as pseudoRepo from '../pseudo-repo';

const mockedRepo = jest.mocked(pseudoRepo);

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
            .send(body);
        expect(res.status).toBe(400);
    });

    it('deleteByMemberId throws → still 200 (best-effort)', async () => {
        mockedRepo.deleteByMemberId.mockRejectedValue(new Error('DB down'));

        const res = await request(app)
            .post('/webhooks/ghost')
            .set('Content-Type', 'application/json')
            .set('X-Ghost-Signature', sign(MEMBER_DELETED_BODY))
            .send(MEMBER_DELETED_BODY);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
    });
});
