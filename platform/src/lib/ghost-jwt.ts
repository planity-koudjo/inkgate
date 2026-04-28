import { createHmac } from 'node:crypto';

export function createGhostAdminJWT(): string {
    const adminKey = process.env.GHOST_ADMIN_API_KEY ?? '';
    const [id, secret] = adminKey.split(':');
    if (!id || !secret) throw new Error('GHOST_ADMIN_API_KEY must be in id:secret format');

    const JWT_EXPIRY_SECONDS = 300;
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', kid: id, typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ iat: now, exp: now + JWT_EXPIRY_SECONDS, aud: '/ghost/api/admin/' })).toString('base64url');
    const sig = createHmac('sha256', Buffer.from(secret, 'hex'))
        .update(`${header}.${payload}`)
        .digest('base64url');

    return `${header}.${payload}.${sig}`;
}
