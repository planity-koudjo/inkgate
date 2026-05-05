import logging from '@tryghost/logging';
import { verifyDownloadToken } from './token';
import { verifyGhostMemberJWT } from './jwt';
import { getMemberTier } from '../lib/ghost-client';
import { TIERS } from '../payments/base';

export const TIER_RANK: Record<string, number> = {
    free: 0,
    ...Object.fromEntries(TIERS.map((tier, i) => [tier, i + 1])),
};
export const VALID_MIN_TIERS = ['free', ...TIERS] as const;

export const ACCESS_TYPES = ['tier', 'oneshot', 'both'] as const;
export type AccessType = (typeof ACCESS_TYPES)[number];

export const VIA = { TOKEN: 'token', TIER: 'tier' } as const;
export type Via = (typeof VIA)[keyof typeof VIA];
export const DEFAULT_ACCESS_TYPE: AccessType = 'both';
export const DEFAULT_MIN_TIER = 'lecteur';

const ACCESS_ALLOWS: Record<AccessType, { token: boolean; tier: boolean }> = {
    tier:    { token: false, tier: true },
    oneshot: { token: true,  tier: false },
    both:    { token: true,  tier: true },
};

export type AccessResult =
    | { granted: true; email: string; via: Via }
    | { granted: false; reason: string };

export async function checkAccess(params: {
    fileId: string;
    minTier: string;
    accessType: AccessType;
    authHeader?: string;
    tokenParam?: string;
    emailParam?: string;
}): Promise<AccessResult> {
    const { fileId, minTier, accessType, authHeader, tokenParam, emailParam } = params;

    // One-shot token path
    if (tokenParam && emailParam && ACCESS_ALLOWS[accessType].token) {
        const valid = verifyDownloadToken(fileId, emailParam, tokenParam);
        if (valid) return { granted: true, email: emailParam, via: VIA.TOKEN };
        return { granted: false, reason: 'Invalid or expired download token' };
    }

    // Ghost member JWT path
    if (authHeader && ACCESS_ALLOWS[accessType].tier) {
        const raw = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
        try {
            const { sub, email } = await verifyGhostMemberJWT(raw);
            const tier = await getMemberTier(sub);
            const required = TIER_RANK[minTier] ?? 0;
            const actual = TIER_RANK[tier] ?? 0;
            if (actual >= required) return { granted: true, email, via: VIA.TIER };
            return { granted: false, reason: `Tier ${tier} insufficient, requires ${minTier}` };
        } catch (err: unknown) {
            logging.error(`[downloads] JWT/tier check failed: ${(err as Error).message}`);
            return { granted: false, reason: 'Authentication failed' };
        }
    }

    return { granted: false, reason: 'No valid credentials provided' };
}
