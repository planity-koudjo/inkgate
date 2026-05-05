import { createGhostAdminJWT } from './ghost-jwt';

const ghostUrl = () => process.env.GHOST_API_URL!;
const GHOST_TIMEOUT_MS = 10_000;
const TIER_CACHE_TTL_MS = 1 * 60 * 1000;

const tierCache = new Map<string, { tier: string; expiresAt: number }>();

function ghostFetch(url: string, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GHOST_TIMEOUT_MS);
    return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export function invalidateMemberTierCache(memberId: string): void {
    tierCache.delete(memberId);
}

export async function getMemberTier(memberId: string): Promise<string> {
    const cached = tierCache.get(memberId);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.tier;
    }

    const token = createGhostAdminJWT();
    const res = await ghostFetch(
        `${ghostUrl()}/ghost/api/admin/members/${memberId}/?include=tiers`,
        { headers: { Authorization: `Ghost ${token}` } },
    );
    if (!res.ok) throw new Error(`Ghost Admin API error: ${res.status}`);
    const body = await res.json() as { members?: unknown };
    if (!Array.isArray(body.members) || body.members.length === 0) {
        throw new Error('Ghost API: unexpected members response shape');
    }
    const members = body.members as Array<{ tiers?: Array<{ slug: string }> }>;
    const tier = members[0]?.tiers?.[0]?.slug?.toLowerCase() ?? 'free';

    tierCache.set(memberId, { tier, expiresAt: Date.now() + TIER_CACHE_TTL_MS });
    return tier;
}

export async function createGhostMember(
    email: string,
    name: string,
    labels?: Array<{ name: string }>,
): Promise<string> {
    const token = createGhostAdminJWT();
    const member: Record<string, unknown> = { email, name };
    if (labels?.length) member['labels'] = labels;
    const res = await ghostFetch(`${ghostUrl()}/ghost/api/admin/members/`, {
        method: 'POST',
        headers: {
            Authorization: `Ghost ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ members: [member] }),
    });

    if (res.status === 422) {
        let body: { errors?: Array<{ type: string; message: string }> } = {};
        try { body = await res.json(); } catch { /* non-JSON 422 */ }
        const errType = body.errors?.[0]?.type;
        if (errType !== 'AlreadyExistsError') {
            throw new Error(`Ghost member create failed: ${body.errors?.[0]?.message ?? 'unknown 422'}`);
        }
        const existing = await getMemberByEmail(email);
        if (!existing) throw new Error('Ghost member exists but not found by email');
        return existing.id;
    }
    if (!res.ok) throw new Error(`Ghost member create failed: ${res.status} ${await res.text()}`);
    const { members } = await res.json() as { members: Array<{ id: string }> };
    return members[0].id;
}

export async function getMemberByEmail(email: string): Promise<{ id: string; name: string } | null> {
    const token = createGhostAdminJWT();
    const filter = encodeURIComponent(`email:'${email.replace(/'/g, "\\'")}'`);
    const res = await ghostFetch(
        `${ghostUrl()}/ghost/api/admin/members/?filter=${filter}&limit=1`,
        { headers: { Authorization: `Ghost ${token}` } },
    );
    if (!res.ok) throw new Error(`Ghost Admin API error: ${res.status}`);
    const { members } = await res.json() as { members: Array<{ id: string; name: string }> };
    return members[0] ?? null;
}

export async function updateGhostName(memberId: string, name: string): Promise<void> {
    const token = createGhostAdminJWT();
    const res = await ghostFetch(`${ghostUrl()}/ghost/api/admin/members/${memberId}/`, {
        method: 'PUT',
        headers: {
            Authorization: `Ghost ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ members: [{ name }] }),
    });
    if (!res.ok) throw new Error(`Ghost member update failed: ${res.status}`);
}

let ghostTiersCache: Map<string, string> | null = null;

export function invalidateGhostTiersCache(): void {
    ghostTiersCache = null;
}

async function getGhostTiers(): Promise<Map<string, string>> {
    if (ghostTiersCache) return ghostTiersCache;
    const token = createGhostAdminJWT();
    const res = await ghostFetch(
        `${ghostUrl()}/ghost/api/admin/tiers/?limit=all`,
        { headers: { Authorization: `Ghost ${token}` } },
    );
    if (!res.ok) throw new Error(`Ghost Admin API error fetching tiers: ${res.status}`);
    const body = await res.json() as { tiers?: Array<{ id: string; slug: string }> };
    const map = new Map<string, string>();
    for (const t of body.tiers ?? []) map.set(t.slug, t.id);
    ghostTiersCache = map;
    return map;
}

export async function updateGhostMemberTier(memberId: string, tier: string): Promise<void> {
    const token = createGhostAdminJWT();
    let tiers: Array<{ id: string }> = [];
    if (tier !== 'free') {
        const tiersMap = await getGhostTiers();
        const tierId = tiersMap.get(tier);
        if (!tierId) throw new Error(`Ghost tier not found for slug: ${tier}`);
        tiers = [{ id: tierId }];
    }
    const res = await ghostFetch(`${ghostUrl()}/ghost/api/admin/members/${memberId}/`, {
        method: 'PUT',
        headers: {
            Authorization: `Ghost ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ members: [{ tiers }] }),
    });
    if (!res.ok) throw new Error(`Ghost member tier update failed: ${res.status}`);
}

export async function sendMagicLink(email: string, emailType: 'signup' | 'signin'): Promise<void> {
    const res = await ghostFetch(`${ghostUrl()}/members/api/send-magic-link/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, emailType }),
    });
    if (res.status !== 201) throw new Error(`Ghost send-magic-link failed: ${res.status}`);
}
