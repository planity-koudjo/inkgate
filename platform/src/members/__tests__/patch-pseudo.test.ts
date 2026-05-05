import request from 'supertest';
import express from 'express';
import membersRouter from '../index';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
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

describe('PATCH /members/pseudo', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        mockedJwt.verifyGhostMemberJWT.mockResolvedValue(JWT_PAYLOAD);
        mockedGhost.updateGhostName.mockResolvedValue(undefined);
    });

    describe('auth', () => {
        it('missing Authorization → 401', async () => {
            const res = await request(app).patch('/members/pseudo').send({ pseudo: 'alice' });
            expect(res.status).toBe(401);
        });

        it('invalid JWT → 401', async () => {
            mockedJwt.verifyGhostMemberJWT.mockRejectedValue(new Error('JWT invalid'));
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer bad')
                .send({ pseudo: 'alice' });
            expect(res.status).toBe(401);
        });
    });

    describe('validation', () => {
        it('missing pseudo → 422', async () => {
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({});
            expect(res.status).toBe(422);
        });

        it('pseudo too short → 422', async () => {
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'ab' });
            expect(res.status).toBe(422);
        });

        it('pseudo with invalid chars → 422', async () => {
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'alice!' });
            expect(res.status).toBe(422);
        });
    });

    describe('update — member already has pseudo', () => {
        it('existing pseudo → updated, 200', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedRepo.updatePseudo.mockResolvedValue(1);
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'newname' });
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ pseudo: 'newname' });
            expect(mockedRepo.updatePseudo).toHaveBeenCalledWith(MEMBER_ID, 'newname');
        });

        it('same pseudo taken by another member → 409', async () => {
            mockedRepo.getByPseudo.mockResolvedValue({ id: '1', member_id: 'other_member', pseudo: 'taken', created_at: new Date() });
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'taken' });
            expect(res.status).toBe(409);
        });

        it('race condition ER_DUP_ENTRY on update → 409', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            const dupErr = Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
            mockedRepo.updatePseudo.mockRejectedValue(dupErr);
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'alice' });
            expect(res.status).toBe(409);
        });
    });

    describe('upsert — orphan member (no pseudo)', () => {
        it('no existing pseudo → inserted, 200', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedRepo.updatePseudo.mockResolvedValue(0);
            mockedRepo.insert.mockResolvedValue(undefined);
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'alice' });
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ pseudo: 'alice' });
            expect(mockedRepo.insert).toHaveBeenCalledWith(MEMBER_ID, 'alice');
            expect(mockedGhost.updateGhostName).toHaveBeenCalledWith(MEMBER_ID, 'alice');
        });

        it('no existing pseudo, pseudo taken → 409', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedRepo.updatePseudo.mockResolvedValue(0);
            const dupErr = Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
            mockedRepo.insert.mockRejectedValue(dupErr);
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'taken' });
            expect(res.status).toBe(409);
            expect(res.body).toMatchObject({ error: 'Pseudo already taken' });
        });

        it('Ghost name sync failure does not fail request', async () => {
            mockedRepo.getByPseudo.mockResolvedValue(null);
            mockedRepo.updatePseudo.mockResolvedValue(0);
            mockedRepo.insert.mockResolvedValue(undefined);
            mockedGhost.updateGhostName.mockRejectedValue(new Error('Ghost down'));
            const res = await request(app)
                .patch('/members/pseudo')
                .set('Authorization', 'Bearer token')
                .send({ pseudo: 'alice' });
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ pseudo: 'alice' });
        });
    });
});
