import request from 'supertest';
import express from 'express';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

// uuid@14 is ESM-only — provide inline CJS implementation for Jest
jest.mock('uuid', () => ({
    validate: (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
    v4: () => 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb',
}));

jest.mock('../r2');
jest.mock('../watermark');
jest.mock('../jwt');
jest.mock('../../lib/ghost-client');
// Partial mock: preserve exported constants (ACCESS_TYPES, VALID_MIN_TIERS, DEFAULT_*)
// used directly in the router — only mock checkAccess function
jest.mock('../access', () => ({
    ...jest.requireActual('../access'),
    checkAccess: jest.fn(),
}));

import { uploadToR2, getFileMetadata, streamFromR2 } from '../r2';
import { watermarkPDF } from '../watermark';
import { checkAccess } from '../access';
import { verifyGhostMemberJWT } from '../jwt';
import { getMemberTier } from '../../lib/ghost-client';

const mockUploadToR2 = jest.mocked(uploadToR2);
const mockGetFileMetadata = jest.mocked(getFileMetadata);
const mockStreamFromR2 = jest.mocked(streamFromR2);
const mockWatermarkPDF = jest.mocked(watermarkPDF);
const mockCheckAccess = jest.mocked(checkAccess);
const mockVerifyGhostMemberJWT = jest.mocked(verifyGhostMemberJWT);
const mockGetMemberTier = jest.mocked(getMemberTier);

import downloadsRouter from '../index';

const app = express();
app.use('/downloads', downloadsRouter);

const ADMIN_KEY = 'test-admin-key-32chars-xxxxxxxxxxxx';

const validMeta = {
    minTier: 'lecteur',
    accessType: 'both' as const,
    description: 'test file',
    originalName: 'document.pdf',
    sizeBytes: 1024,
};

beforeEach(() => {
    jest.clearAllMocks();
    process.env.PLATFORM_ADMIN_KEY = ADMIN_KEY;
    process.env.DOWNLOAD_SECRET = 'test-secret-32-chars-minimum-xxxx';
    mockUploadToR2.mockResolvedValue(undefined);
    mockGetFileMetadata.mockResolvedValue(validMeta);
    mockStreamFromR2.mockResolvedValue(Buffer.from('%PDF-1.4 test'));
    mockWatermarkPDF.mockResolvedValue(Buffer.from('%PDF-1.4 watermarked'));
    mockCheckAccess.mockResolvedValue({ granted: true, email: 'a@b.com', via: 'token' });
    mockVerifyGhostMemberJWT.mockResolvedValue({ sub: 'member_1', email: 'a@b.com', exp: 9999999999, iat: 0 });
    mockGetMemberTier.mockResolvedValue('lecteur');
});

afterEach(() => {
    delete process.env.PLATFORM_ADMIN_KEY;
    delete process.env.DOWNLOAD_SECRET;
});

// ─── POST /upload ───────────────────────────────────────────────────────────

describe('POST /downloads/upload — auth', () => {
    it('PLATFORM_ADMIN_KEY absent → 500', async () => {
        delete process.env.PLATFORM_ADMIN_KEY;
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(500);
    });

    it('mauvais Bearer → 401', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', 'Bearer wrong-key')
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(401);
    });
});

describe('POST /downloads/upload — validation', () => {
    it('pas de fichier → 400', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`);
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/No file/);
    });

    it('fileId non-UUID → 400', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .field('fileId', 'not-a-uuid')
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/UUID/);
    });

    it('accessType invalide → 400', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .field('accessType', 'invalid')
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/accessType must be one of/);
    });

    it('description > 200 chars → 400', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .field('description', 'x'.repeat(201))
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/200/);
    });
});

describe('POST /downloads/upload — succès', () => {
    it('sans fileId → fileId auto-généré (UUID), retourné dans body', async () => {
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(true);
        expect(res.body.fileId).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('fileId UUID valide fourni → uploadToR2 appelé avec ce fileId', async () => {
        const fid = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .field('fileId', fid)
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(mockUploadToR2).toHaveBeenCalledWith(fid, expect.any(Buffer), expect.any(Object));
    });

    it('uploadToR2 throw → 500', async () => {
        mockUploadToR2.mockRejectedValue(new Error('R2 down'));
        const res = await request(app)
            .post('/downloads/upload')
            .set('Authorization', `Bearer ${ADMIN_KEY}`)
            .attach('file', Buffer.from('%PDF'), 'test.pdf');
        expect(res.status).toBe(500);
        expect(res.body.error).toBe('Upload failed');
    });
});

// ─── GET /:fileId ────────────────────────────────────────────────────────────

const VALID_FILE_ID = 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff';

describe('GET /downloads/:fileId — validation', () => {
    it('fileId non-UUID → 400', async () => {
        const res = await request(app).get('/downloads/not-a-uuid');
        expect(res.status).toBe(400);
    });
});

describe('GET /downloads/:fileId — metadata', () => {
    it('getFileMetadata retourne null → 404', async () => {
        mockGetFileMetadata.mockResolvedValue(null);
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('File not found');
    });

    it('getFileMetadata throw → 503', async () => {
        mockGetFileMetadata.mockRejectedValue(new Error('R2 unavailable'));
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(503);
        expect(res.body.error).toBe('Storage unavailable');
    });
});

describe('GET /downloads/:fileId — taille', () => {
    it('fichier > DOWNLOAD_MAX_WATERMARK_BYTES → 413', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, sizeBytes: 200 * 1024 * 1024 });
        process.env.DOWNLOAD_MAX_WATERMARK_BYTES = String(100 * 1024 * 1024);
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(413);
        delete process.env.DOWNLOAD_MAX_WATERMARK_BYTES;
    });

    it('DOWNLOAD_MAX_WATERMARK_BYTES=0 désactive le garde → pas de 413', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, sizeBytes: 999 * 1024 * 1024 });
        process.env.DOWNLOAD_MAX_WATERMARK_BYTES = '0';
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).not.toBe(413);
        delete process.env.DOWNLOAD_MAX_WATERMARK_BYTES;
    });
});

describe('GET /downloads/:fileId — accès', () => {
    it('checkAccess denied → 403 avec reason', async () => {
        mockCheckAccess.mockResolvedValue({ granted: false, reason: 'Tier insufficient' });
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toBe('Tier insufficient');
    });
});

describe('GET /downloads/:fileId — succès', () => {
    it('accès granted → streamFromR2 et watermarkPDF appelés', async () => {
        await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(mockStreamFromR2).toHaveBeenCalledWith(VALID_FILE_ID);
        expect(mockWatermarkPDF).toHaveBeenCalledWith(expect.any(Buffer), 'a@b.com');
    });

    it('accès granted → 200, Content-Type application/pdf', async () => {
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/application\/pdf/);
    });

    it('accès granted → Content-Disposition attachment', async () => {
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.headers['content-disposition']).toMatch(/attachment/);
    });

    it('streamFromR2 throw → 500', async () => {
        mockStreamFromR2.mockRejectedValue(new Error('stream error'));
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(500);
        expect(res.body.error).toBe('Download failed');
    });

    it('watermarkPDF throw → 500', async () => {
        mockWatermarkPDF.mockRejectedValue(new Error('pdf-lib error'));
        const res = await request(app).get(`/downloads/${VALID_FILE_ID}`);
        expect(res.status).toBe(500);
        expect(res.body.error).toBe('Download failed');
    });
});

// ─── POST /:fileId/token ─────────────────────────────────────────────────────

describe('POST /downloads/:fileId/token — validation', () => {
    it('fileId non-UUID → 400', async () => {
        const res = await request(app).post('/downloads/not-a-uuid/token');
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/Invalid file ID/);
    });

    it('sans Authorization header → 401', async () => {
        const res = await request(app).post(`/downloads/${VALID_FILE_ID}/token`);
        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/Authorization/);
    });
});

describe('POST /downloads/:fileId/token — metadata', () => {
    it('fichier inexistant → 404', async () => {
        mockGetFileMetadata.mockResolvedValue(null);
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer some.jwt.token');
        expect(res.status).toBe(404);
        expect(res.body.error).toBe('File not found');
    });

    it('getFileMetadata throw → 503', async () => {
        mockGetFileMetadata.mockRejectedValue(new Error('R2 down'));
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer some.jwt.token');
        expect(res.status).toBe(503);
        expect(res.body.error).toBe('Storage unavailable');
    });

    it('accessType=tier → 400 token non supporté', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, accessType: 'tier' as const });
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer some.jwt.token');
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/token-based/);
    });
});

describe('POST /downloads/:fileId/token — auth', () => {
    it('JWT invalide (throw) → 401', async () => {
        mockVerifyGhostMemberJWT.mockRejectedValue(new Error('JWT expired'));
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer bad.jwt.token');
        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Authentication failed');
    });

    it('tier insuffisant → 403', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, minTier: 'intime' });
        mockGetMemberTier.mockResolvedValue('lecteur');
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer valid.jwt.token');
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/insufficient/);
    });
});

describe('POST /downloads/:fileId/token — succès', () => {
    it('JWT valide + tier suffisant → 200 { token, email }', async () => {
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer valid.jwt.token');
        expect(res.status).toBe(200);
        expect(res.body.token).toMatch(/^\d+\.[0-9a-f]+$/);
        expect(res.body.email).toBe('a@b.com');
    });

    it('Bearer prefix strippé avant JWT verification', async () => {
        await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer valid.jwt.token');
        expect(mockVerifyGhostMemberJWT).toHaveBeenCalledWith('valid.jwt.token');
    });

    it('accessType=oneshot → 200 (token supporté)', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, accessType: 'oneshot' as const });
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer valid.jwt.token');
        expect(res.status).toBe(200);
    });

    it('tier supérieur (collector ≥ intime) → 200', async () => {
        mockGetFileMetadata.mockResolvedValue({ ...validMeta, minTier: 'intime' });
        mockGetMemberTier.mockResolvedValue('collector');
        const res = await request(app)
            .post(`/downloads/${VALID_FILE_ID}/token`)
            .set('Authorization', 'Bearer valid.jwt.token');
        expect(res.status).toBe(200);
    });
});
