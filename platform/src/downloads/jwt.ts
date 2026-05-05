const EXPECTED_ALG = 'RS256';

interface JWTPayload {
    sub: string;
    email: string;
    exp: number;
    iat: number;
}

let jwksCache: Record<string, CryptoKey> = Object.create(null) as Record<string, CryptoKey>;
let jwksCachedAt = 0;
let fetchInFlight: Promise<void> | null = null;
const JWKS_TTL = 3600_000; // 1h

async function refreshJwksCache(): Promise<void> {
    // Coalesce concurrent cache misses — all waiters share one fetch
    if (fetchInFlight) {
        await fetchInFlight;
        return;
    }

    fetchInFlight = (async () => {
        const baseUrl = process.env.GHOST_API_URL!;
        const isLocal = baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1');
        if (!isLocal && !baseUrl.startsWith('https://')) {
            throw new Error(`GHOST_API_URL must use HTTPS in production (got: ${baseUrl})`);
        }
        const url = `${baseUrl}/.well-known/jwks.json`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) throw new Error(`JWKS fetch failed: ${res.status}`);

            const { keys } = await res.json() as { keys: JsonWebKey[] };
            if (!Array.isArray(keys) || keys.length === 0) {
                throw new Error('JWKS response has no keys');
            }

            const newCache: Record<string, CryptoKey> = Object.create(null) as Record<string, CryptoKey>;
            for (const jwk of keys) {
                const kid = (jwk as Record<string, string>)['kid'];
                if (!kid) continue;
                newCache[kid] = await crypto.subtle.importKey(
                    'jwk',
                    jwk,
                    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
                    false,
                    ['verify'],
                );
            }
            if (Object.keys(newCache).length === 0) {
                throw new Error('JWKS: no importable keys found');
            }
            // Atomic swap — never expose a partially-populated cache
            jwksCache = newCache;
            jwksCachedAt = Date.now();
        } finally {
            clearTimeout(timer);
            fetchInFlight = null;
        }
    })();

    await fetchInFlight;
}

async function getPublicKey(kid: string): Promise<CryptoKey> {
    if (jwksCache[kid] && Date.now() - jwksCachedAt < JWKS_TTL) {
        return jwksCache[kid];
    }
    await refreshJwksCache();
    const key = jwksCache[kid];
    if (!key) throw new Error(`No JWKS key for kid=${kid}`);
    return key;
}

export async function verifyGhostMemberJWT(token: string): Promise<JWTPayload> {
    if (token.length > 10_000) throw new Error('JWT too long');

    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Malformed JWT');

    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString()) as { kid: string; alg: string };
    if (header.alg !== EXPECTED_ALG) throw new Error(`Unexpected JWT algorithm: ${header.alg}`);

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString()) as JWTPayload;

    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) throw new Error('JWT expired');

    const key = await getPublicKey(header.kid);
    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = Buffer.from(sigB64, 'base64url');
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
    if (!valid) throw new Error('JWT signature invalid');

    return payload;
}
