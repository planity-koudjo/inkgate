// jwt.ts uses module-level cache — reset between tests via jest.resetModules()
// crypto.subtle mocked: tests logic paths, not RSA math

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

const FAKE_KID = 'key-1';
const FAKE_KEY = {} as CryptoKey;
const FAKE_JWKS = { keys: [{ kty: 'RSA', kid: FAKE_KID, n: 'abc', e: 'AQAB' }] };

function mockCryptoSubtle(overrides: Partial<typeof crypto.subtle> = {}) {
    Object.defineProperty(global, 'crypto', {
        value: {
            subtle: {
                importKey: jest.fn().mockResolvedValue(FAKE_KEY),
                verify: jest.fn().mockResolvedValue(true),
                ...overrides,
            },
        },
        writable: true,
        configurable: true,
    });
}

function mockFetch(body: unknown, ok = true) {
    global.fetch = jest.fn().mockResolvedValue({
        ok,
        json: () => Promise.resolve(body),
        status: ok ? 200 : 500,
    } as Response);
}

function makeJWT(header: object, payload: object, sigB64 = 'dmFsaWRzaWc') {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${enc(header)}.${enc(payload)}.${sigB64}`;
}

function freshModule() {
    jest.resetModules();
    return require('../jwt') as { verifyGhostMemberJWT: (token: string) => Promise<unknown> };
}

const VALID_HEADER = { alg: 'RS256', kid: FAKE_KID };
const VALID_PAYLOAD = { sub: 'user_1', email: 'a@b.com', exp: Math.floor(Date.now() / 1000) + 3600, iat: 0 };

beforeEach(() => {
    process.env.GHOST_API_URL = 'https://ghost.example.com';
    mockCryptoSubtle();
    mockFetch(FAKE_JWKS);
});

afterEach(() => {
    delete process.env.GHOST_API_URL;
});

describe('verifyGhostMemberJWT — input guards', () => {
    it('token too long → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        await expect(verifyGhostMemberJWT('x'.repeat(10_001))).rejects.toThrow('JWT too long');
    });

    it('malformed JWT (2 parts) → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        await expect(verifyGhostMemberJWT('a.b')).rejects.toThrow('Malformed JWT');
    });

    it('wrong algorithm → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT({ alg: 'HS256', kid: FAKE_KID }, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('Unexpected JWT algorithm');
    });

    it('expired token → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, { ...VALID_PAYLOAD, exp: Math.floor(Date.now() / 1000) - 1 });
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWT expired');
    });

    it('exp as string → throws (bypass prevention)', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, { ...VALID_PAYLOAD, exp: 'never' });
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWT expired');
    });

    it('exp as Infinity → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        // JSON.stringify turns Infinity → null, so this arrives as null
        const payloadStr = `{"sub":"u","email":"a@b.com","exp":null,"iat":0}`;
        const token = `${Buffer.from(JSON.stringify(VALID_HEADER)).toString('base64url')}.${Buffer.from(payloadStr).toString('base64url')}.sig`;
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWT expired');
    });
});

describe('verifyGhostMemberJWT — JWKS fetch', () => {
    it('JWKS fetch fails → throws', async () => {
        mockFetch({}, false);
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWKS fetch failed');
    });

    it('JWKS returns empty keys array → throws', async () => {
        mockFetch({ keys: [] });
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWKS response has no keys');
    });

    it('JWKS keys all missing kid → throws', async () => {
        mockFetch({ keys: [{ kty: 'RSA', n: 'abc', e: 'AQAB' }] });
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWKS: no importable keys found');
    });

    it('kid not in JWKS → throws', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT({ alg: 'RS256', kid: 'unknown-kid' }, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('No JWKS key for kid=unknown-kid');
    });

    it('non-HTTPS GHOST_API_URL in prod → throws', async () => {
        process.env.GHOST_API_URL = 'http://ghost.example.com';
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('GHOST_API_URL must use HTTPS');
    });

    it('localhost HTTP URL → allowed (dev mode)', async () => {
        process.env.GHOST_API_URL = 'http://localhost:2368';
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).resolves.toBeDefined();
    });

    it('concurrent JWKS fetches → only one fetch (singleton)', async () => {
        let resolveFetch!: (v: unknown) => void;
        const fetchPromise = new Promise(resolve => { resolveFetch = resolve; });
        global.fetch = jest.fn().mockReturnValue(fetchPromise.then(() => ({
            ok: true,
            json: () => Promise.resolve(FAKE_JWKS),
        })));

        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);

        const p1 = verifyGhostMemberJWT(token);
        const p2 = verifyGhostMemberJWT(token);
        resolveFetch(undefined);

        await Promise.all([p1, p2]);
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });
});

describe('verifyGhostMemberJWT — signature', () => {
    it('invalid signature → throws', async () => {
        mockCryptoSubtle({ importKey: jest.fn().mockResolvedValue(FAKE_KEY), verify: jest.fn().mockResolvedValue(false) });
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        await expect(verifyGhostMemberJWT(token)).rejects.toThrow('JWT signature invalid');
    });

    it('valid token → returns payload', async () => {
        const { verifyGhostMemberJWT } = freshModule();
        const token = makeJWT(VALID_HEADER, VALID_PAYLOAD);
        const result = await verifyGhostMemberJWT(token) as typeof VALID_PAYLOAD;
        expect(result.sub).toBe('user_1');
        expect(result.email).toBe('a@b.com');
    });
});
