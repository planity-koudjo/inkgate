import request from 'supertest';
import express from 'express';
import captureRouter from '../index';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
jest.mock('../ghost');
jest.mock('../mailerlite');

import * as ghostMod from '../ghost';
import * as mailerliteMod from '../mailerlite';

const mockedGhost = jest.mocked(ghostMod);
const mockedMailerLite = jest.mocked(mailerliteMod);

const app = express();
app.use('/capture', captureRouter);

describe('POST /capture — validation', () => {
    it('missing email → 400', async () => {
        const res = await request(app).post('/capture').send({ name: 'Alice' });
        expect(res.status).toBe(400);
    });

    it('invalid email → 400', async () => {
        const res = await request(app).post('/capture').send({ email: 'notanemail' });
        expect(res.status).toBe(400);
    });

    it('no body → 400', async () => {
        const res = await request(app).post('/capture');
        expect(res.status).toBe(400);
    });
});

describe('POST /capture — success', () => {
    it('valid email → 200, both services called', async () => {
        mockedGhost.createGhostMember.mockResolvedValue('member_123');
        mockedMailerLite.addToMailerLite.mockResolvedValue(undefined);

        const res = await request(app)
            .post('/capture')
            .send({ email: 'test@example.com', name: 'Alice', groupId: 'grp1' });

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true });
        expect(mockedGhost.createGhostMember).toHaveBeenCalledWith(
            'test@example.com', 'Alice', [{ name: 'inline-capture' }],
        );
        expect(mockedMailerLite.addToMailerLite).toHaveBeenCalledWith('test@example.com', 'Alice', 'grp1');
    });

    it('name defaults to empty string when omitted', async () => {
        mockedGhost.createGhostMember.mockResolvedValue('member_123');
        mockedMailerLite.addToMailerLite.mockResolvedValue(undefined);

        await request(app).post('/capture').send({ email: 'test@example.com' });

        expect(mockedGhost.createGhostMember).toHaveBeenCalledWith(
            'test@example.com', '', [{ name: 'inline-capture' }],
        );
        expect(mockedMailerLite.addToMailerLite).toHaveBeenCalledWith('test@example.com', '', undefined);
    });
});

describe('POST /capture — errors', () => {
    it('createGhostMember throws → 500', async () => {
        mockedGhost.createGhostMember.mockRejectedValue(new Error('Ghost down'));

        const res = await request(app).post('/capture').send({ email: 'test@example.com' });

        expect(res.status).toBe(500);
        expect(res.body).toEqual({ error: 'Capture failed' });
    });

    it('addToMailerLite throws → 500', async () => {
        mockedGhost.createGhostMember.mockResolvedValue('member_123');
        mockedMailerLite.addToMailerLite.mockRejectedValue(new Error('MailerLite down'));

        const res = await request(app).post('/capture').send({ email: 'test@example.com' });

        expect(res.status).toBe(500);
        expect(res.body).toEqual({ error: 'Capture failed' });
    });
});
