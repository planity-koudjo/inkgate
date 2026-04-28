import { createHmac, timingSafeEqual } from 'node:crypto';

const TTL = 72 * 3600 * 1000; // 72h

function secret(): string {
    return process.env.DOWNLOAD_SECRET ?? '';
}

export function generateDownloadToken(fileId: string, email: string): string {
    const exp = Date.now() + TTL;
    const payload = `${fileId}:${email}:${exp}`;
    const sig = createHmac('sha256', secret()).update(payload).digest('hex');
    return `${exp}.${sig}`;
}

export function verifyDownloadToken(fileId: string, email: string, token: string): boolean {
    const dotIdx = token.indexOf('.');
    if (dotIdx === -1) return false;

    const expStr = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    const exp = Number(expStr);

    if (isNaN(exp) || Date.now() > exp) return false;

    const payload = `${fileId}:${email}:${exp}`;
    const expected = createHmac('sha256', secret()).update(payload).digest('hex');

    try {
        return timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
    } catch {
        return false;
    }
}
