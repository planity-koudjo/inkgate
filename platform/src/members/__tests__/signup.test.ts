import request from 'supertest';
import express from 'express';
import membersRouter from '../index';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
// Disable rate limiter so tests don't hit 429 after 10 requests
jest.mock('express-rate-limit', () => () => (_req: unknown, _res: unknown, next: () => void) => next());
jest.mock('../pseudo-repo');
jest.mock('../../lib/ghost-client');
jest.mock('../../downloads/jwt');

import * as pseudoRepo from '../pseudo-repo';
import * as ghostClient from '../../lib/ghost-client';
import * as jwt from '../../downloads/jwt';

const mockedRepo = jest.mocked(pseudoRepo);
const mockedGhost = jest.mocked(ghostClient);
const mockedJwt = jest.mocked(jwt);

const app = express();
app.use('/members', membersRouter);

const MEMBER_ID = 'member_abc123';
const JWT_PAYLOAD = { sub: MEMBER_ID, email: 'test@example.com', exp: 9_999_999_999, iat: 1_000 };

// ─── POST /members/signup ───────────────────────────────────────────────────

describe('POST /members/signup', () => {
    describe('validation', () => {
        it('missing email → 422', async () => {
            const res = await request(app).post('/members/signup').send({ pseudo: 'alice' });
            expect(res.status).toBe(422);
        });

        it('invalid email → 422', async () => {
            const res = await request(app).post('/members/signup').send({ email: 'notanemail', pseudo: 'alice' });
            expect(res.status).toBe(422);
        });

        it('missing pseudo → 422', async () => {
            const res = await request(app).post('/members/signup').send({ email: 'a@b.com' });
            expect(res.status).toBe(422);
        });

        it('pseudo too short → 422', async () => {
            const res = await request(app).post('/members/signup').send({ email: 'a@b.com', pseudo: 'ab' });
            expect(res.status).toBe(422);
        });

        it('pseudo invalid chars → 422', async () => {
            const res = await request(app).post('/members/signup').send({ email: 'a@b.com', pseudo: 'alice!' });
            expect(res.status).toBe(422);
        });

        it('no body → 422', async () => {
            const res = await request(app).post('/members/signup');
            expect(res.status).toBe(422);
        });
    });

    describe('new member', () => {
        it('valid signup → 201, creates member + pseudo + sends signup magic link', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(null);
            mockedGhost.createGhostMember.mockResolvedValue(MEMBER_ID);
            mockedRepo.insert.mockResolvedValue(undefined);
            mockedGhost.sendMagicLink.mockResolvedValue(undefined);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'new@example.com', pseudo: 'alice' });

            expect(res.status).toBe(201);
            expect(res.body).toEqual({ ok: true });
            expect(mockedGhost.createGhostMember).toHaveBeenCalledWith('new@example.com', 'alice');
            expect(mockedRepo.insert).toHaveBeenCalledWith(MEMBER_ID, 'alice');
            expect(mockedGhost.sendMagicLink).toHaveBeenCalledWith('new@example.com', 'signup');
        });

        it('pseudo normalised to lowercase', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(null);
            mockedGhost.createGhostMember.mockResolvedValue(MEMBER_ID);
            mockedRepo.insert.mockResolvedValue(undefined);
            mockedGhost.sendMagicLink.mockResolvedValue(undefined);

            await request(app).post('/members/signup').send({ email: 'new@example.com', pseudo: 'ALICE' });

            expect(mockedRepo.getByPseudo).toHaveBeenCalledWith('alice');
            expect(mockedGhost.createGhostMember).toHaveBeenCalledWith('new@example.com', 'alice');
        });

        it('pseudo taken by another → 409, createGhostMember not called', async () => {
            mockedRepo.getByPseudo.mockResolvedValue({ member_id: 'other', pseudo: 'alice' } as never);
            mockedGhost.getMemberByEmail.mockResolvedValue(null);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'new@example.com', pseudo: 'alice' });

            expect(res.status).toBe(409);
            expect(mockedGhost.createGhostMember).not.toHaveBeenCalled();
        });

        it('insert race condition ER_DUP_ENTRY → 409', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(null);
            mockedGhost.createGhostMember.mockResolvedValue(MEMBER_ID);
            mockedRepo.insert.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'new@example.com', pseudo: 'alice' });

            expect(res.status).toBe(409);
        });
    });

    describe('existing member with pseudo', () => {
        const existingMember = { id: MEMBER_ID, name: 'alice' };
        const existingPseudo = { id: 'row1', member_id: MEMBER_ID, pseudo: 'alice', created_at: new Date() };

        it('idempotent (same pseudo) → 201, sends signin magic link', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(existingPseudo);
            mockedGhost.getMemberByEmail.mockResolvedValue(existingMember);
            mockedRepo.getByMemberId.mockResolvedValue(existingPseudo);
            mockedGhost.sendMagicLink.mockResolvedValue(undefined);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'test@example.com', pseudo: 'alice' });

            expect(res.status).toBe(201);
            expect(mockedGhost.sendMagicLink).toHaveBeenCalledWith('test@example.com', 'signin');
            expect(mockedRepo.insert).not.toHaveBeenCalled();
        });

        it('different pseudo → 422, no magic link sent', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(existingMember);
            mockedRepo.getByMemberId.mockResolvedValue(existingPseudo);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'test@example.com', pseudo: 'bob' });

            expect(res.status).toBe(422);
            expect(mockedGhost.sendMagicLink).not.toHaveBeenCalled();
        });
    });

    describe('orphan member (exists in Ghost, no pseudo)', () => {
        const orphan = { id: MEMBER_ID, name: '' };

        it('pseudo available → 201, inserts + updateGhostName + sends signin magic link', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(orphan);
            mockedRepo.getByMemberId.mockResolvedValue(null);
            mockedRepo.insert.mockResolvedValue(undefined);
            mockedGhost.updateGhostName.mockResolvedValue(undefined);
            mockedGhost.sendMagicLink.mockResolvedValue(undefined);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'orphan@example.com', pseudo: 'alice' });

            expect(res.status).toBe(201);
            expect(mockedRepo.insert).toHaveBeenCalledWith(MEMBER_ID, 'alice');
            expect(mockedGhost.updateGhostName).toHaveBeenCalledWith(MEMBER_ID, 'alice');
            expect(mockedGhost.sendMagicLink).toHaveBeenCalledWith('orphan@example.com', 'signin');
        });

        it('pseudo taken → 409, insert not called', async () => {
            mockedRepo.getByPseudo.mockResolvedValue({ member_id: 'other', pseudo: 'alice' } as never);
            mockedGhost.getMemberByEmail.mockResolvedValue(orphan);
            mockedRepo.getByMemberId.mockResolvedValue(null);

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'orphan@example.com', pseudo: 'alice' });

            expect(res.status).toBe(409);
            expect(mockedRepo.insert).not.toHaveBeenCalled();
        });

        it('insert race condition ER_DUP_ENTRY → 409', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedGhost.getMemberByEmail.mockResolvedValue(orphan);
            mockedRepo.getByMemberId.mockResolvedValue(null);
            mockedRepo.insert.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));

            const res = await request(app)
                .post('/members/signup')
                .send({ email: 'orphan@example.com', pseudo: 'alice' });

            expect(res.status).toBe(409);
        });
    });
});

// ─── GET /members/pseudo-available ──────────────────────────────────────────

describe('GET /members/pseudo-available', () => {
    it('available → true', async () => {
        mockedRepo.getByPseudo.mockResolvedValue(null);
        const res = await request(app).get('/members/pseudo-available?pseudo=alice');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ available: true });
    });

    it('taken → false', async () => {
        mockedRepo.getByPseudo.mockResolvedValue({ pseudo: 'alice' } as never);
        const res = await request(app).get('/members/pseudo-available?pseudo=alice');
        expect(res.body).toEqual({ available: false });
    });

    it('missing param → false', async () => {
        const res = await request(app).get('/members/pseudo-available');
        expect(res.body).toEqual({ available: false });
    });

    it('invalid format → false, no DB call', async () => {
        const res = await request(app).get('/members/pseudo-available?pseudo=ab');
        expect(res.body).toEqual({ available: false });
        expect(mockedRepo.getByPseudo).not.toHaveBeenCalled();
    });

    it('case-insensitive (ALICE → checks alice)', async () => {
        mockedRepo.getByPseudo.mockResolvedValue(null);
        await request(app).get('/members/pseudo-available?pseudo=ALICE');
        expect(mockedRepo.getByPseudo).toHaveBeenCalledWith('alice');
    });
});

// ─── GET /members/pseudo ────────────────────────────────────────────────────

describe('GET /members/pseudo', () => {
    it('missing Authorization → 401', async () => {
        const res = await request(app).get('/members/pseudo');
        expect(res.status).toBe(401);
    });

    it('invalid JWT → 401', async () => {
        mockedJwt.verifyGhostMemberJWT.mockRejectedValue(new Error('JWT expired'));
        const res = await request(app)
            .get('/members/pseudo')
            .set('Authorization', 'Bearer badtoken');
        expect(res.status).toBe(401);
    });

    it('valid JWT, pseudo found → 200 with pseudo', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByMemberId.mockResolvedValue({ id: 'r1', member_id: MEMBER_ID, pseudo: 'alice', created_at: new Date() });

        const res = await request(app)
            .get('/members/pseudo')
            .set('Authorization', 'Bearer validtoken');

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ pseudo: 'alice' });
    });

    it('valid JWT, no pseudo → 404', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByMemberId.mockResolvedValue(null);

        const res = await request(app)
            .get('/members/pseudo')
            .set('Authorization', 'Bearer validtoken');

        expect(res.status).toBe(404);
    });
});

// ─── PATCH /members/pseudo ──────────────────────────────────────────────────

describe('PATCH /members/pseudo', () => {
    it('missing Authorization → 401', async () => {
        const res = await request(app).patch('/members/pseudo').send({ pseudo: 'bob' });
        expect(res.status).toBe(401);
    });

    it('invalid JWT → 401', async () => {
        mockedJwt.verifyGhostMemberJWT.mockRejectedValue(new Error('JWT invalid'));
        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer badtoken')
            .send({ pseudo: 'bob' });
        expect(res.status).toBe(401);
    });

    it('missing pseudo → 422 (pseudo validated before JWT verify)', async () => {
        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({});
        expect(res.status).toBe(422);
        expect(mockedJwt.verifyGhostMemberJWT).not.toHaveBeenCalled();
    });

    it('success → 200 with new pseudo, updateGhostName called', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByPseudo.mockResolvedValue(null);
        mockedRepo.updatePseudo.mockResolvedValue(1);
        mockedGhost.updateGhostName.mockResolvedValue(undefined);

        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({ pseudo: 'bob' });

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ pseudo: 'bob' });
        expect(mockedRepo.updatePseudo).toHaveBeenCalledWith(MEMBER_ID, 'bob');
        expect(mockedGhost.updateGhostName).toHaveBeenCalledWith(MEMBER_ID, 'bob');
    });

    it('pseudo taken by other → 409', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByPseudo.mockResolvedValue({ member_id: 'other_member', pseudo: 'bob' } as never);

        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({ pseudo: 'bob' });

        expect(res.status).toBe(409);
        expect(mockedRepo.updatePseudo).not.toHaveBeenCalled();
    });

    it('pseudo taken by same member (no-op) → 200, updateGhostName still called', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByPseudo.mockResolvedValue({ member_id: MEMBER_ID, pseudo: 'alice' } as never);
        mockedRepo.updatePseudo.mockResolvedValue(1);
        mockedGhost.updateGhostName.mockResolvedValue(undefined);

        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({ pseudo: 'alice' });

        expect(res.status).toBe(200);
        expect(mockedGhost.updateGhostName).toHaveBeenCalledWith(MEMBER_ID, 'alice');
    });

    it('0 rows updated (orphan — no pseudo yet) → upsert → 200', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByPseudo.mockResolvedValue(null);
        mockedRepo.updatePseudo.mockResolvedValue(0);
        mockedRepo.insert.mockResolvedValue(undefined);
        mockedGhost.updateGhostName.mockResolvedValue(undefined);

        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({ pseudo: 'bob' });

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ pseudo: 'bob' });
        expect(mockedRepo.insert).toHaveBeenCalledWith(MEMBER_ID, 'bob');
        expect(mockedGhost.updateGhostName).toHaveBeenCalledWith(MEMBER_ID, 'bob');
    });

    it('update race condition ER_DUP_ENTRY → 409', async () => {
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedRepo.getByPseudo.mockResolvedValue(null);
        mockedRepo.updatePseudo.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));

        const res = await request(app)
            .patch('/members/pseudo')
            .set('Authorization', 'Bearer validtoken')
            .send({ pseudo: 'bob' });

        expect(res.status).toBe(409);
    });
});
