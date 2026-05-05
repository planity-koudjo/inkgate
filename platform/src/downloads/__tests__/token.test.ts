import { generateDownloadToken, verifyDownloadToken } from '../token';

beforeEach(() => {
    process.env.DOWNLOAD_SECRET = 'test-secret-32-chars-minimum-xxxx';
});

afterEach(() => {
    delete process.env.DOWNLOAD_SECRET;
    jest.restoreAllMocks();
});

describe('generateDownloadToken — DOWNLOAD_SECRET absent', () => {
    it('DOWNLOAD_SECRET absent → throw', () => {
        delete process.env.DOWNLOAD_SECRET;
        expect(() => generateDownloadToken('file-1', 'a@b.com')).toThrow('DOWNLOAD_SECRET');
    });
});

describe('generateDownloadToken', () => {
    it('retourne format {exp}.{sig}', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        expect(token).toMatch(/^\d+\.[0-9a-f]+$/);
    });

    it('TTL par défaut ≈ 72h (± 5s)', () => {
        const before = Date.now();
        const token = generateDownloadToken('file-1', 'a@b.com');
        const exp = Number(token.split('.')[0]);
        const ttl = exp - before;
        expect(ttl).toBeGreaterThan(72 * 3600 * 1000 - 5000);
        expect(ttl).toBeLessThan(72 * 3600 * 1000 + 5000);
    });

    it('TTL custom 5 min → expiry ≈ 5 min (± 5s)', () => {
        const before = Date.now();
        const token = generateDownloadToken('file-1', 'a@b.com', 5 * 60 * 1000);
        const exp = Number(token.split('.')[0]);
        const ttl = exp - before;
        expect(ttl).toBeGreaterThan(5 * 60 * 1000 - 5000);
        expect(ttl).toBeLessThan(5 * 60 * 1000 + 5000);
    });
});

describe('verifyDownloadToken — cas valides', () => {
    it('token généré → true', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        expect(verifyDownloadToken('file-1', 'a@b.com', token)).toBe(true);
    });
});

describe('verifyDownloadToken — cas invalides', () => {
    it('token expiré → false', () => {
        const pastExp = Date.now() - 1000;
        const { createHmac } = require('node:crypto') as typeof import('node:crypto');
        const payload = `file-1:a@b.com:${pastExp}`;
        const sig = createHmac('sha256', process.env.DOWNLOAD_SECRET!).update(payload).digest('hex');
        const token = `${pastExp}.${sig}`;
        expect(verifyDownloadToken('file-1', 'a@b.com', token)).toBe(false);
    });

    it('sans point séparateur → false', () => {
        expect(verifyDownloadToken('file-1', 'a@b.com', 'invalidsignature')).toBe(false);
    });

    it('exp non numérique → false', () => {
        expect(verifyDownloadToken('file-1', 'a@b.com', 'notanumber.abc123')).toBe(false);
    });

    it('signature trafiquée (1 char changé) → false', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        const [exp, sig] = token.split('.');
        const tampered = sig.slice(0, -1) + (sig.slice(-1) === 'a' ? 'b' : 'a');
        expect(verifyDownloadToken('file-1', 'a@b.com', `${exp}.${tampered}`)).toBe(false);
    });

    it('signature tronquée (longueur différente) → false, pas de throw', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        const exp = token.split('.')[0];
        expect(verifyDownloadToken('file-1', 'a@b.com', `${exp}.abcd`)).toBe(false);
    });

    it('fileId différent → false', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        expect(verifyDownloadToken('file-2', 'a@b.com', token)).toBe(false);
    });

    it('email différent → false', () => {
        const token = generateDownloadToken('file-1', 'a@b.com');
        expect(verifyDownloadToken('file-1', 'other@b.com', token)).toBe(false);
    });
});
