import { createGhostMember, getMemberTier, invalidateMemberTierCache, updateGhostMemberTier, invalidateGhostTiersCache } from '../ghost-client';

jest.mock('../ghost-jwt', () => ({
    createGhostAdminJWT: () => 'mock-jwt-token',
}));

let fetchMock: jest.Mock;

beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    process.env.GHOST_API_URL = 'http://ghost.test';
});

afterEach(() => {
    delete process.env.GHOST_API_URL;
});

function makeResponse(status: number, body: unknown, ok = status < 400): Response {
    return {
        status,
        ok,
        json: async () => body,
        text: async () => JSON.stringify(body),
    } as unknown as Response;
}

describe('createGhostMember — 422 handling', () => {
    it('422 AlreadyExistsError → returns existing member ID', async () => {
        fetchMock
            .mockResolvedValueOnce(makeResponse(422, {
                errors: [{ type: 'AlreadyExistsError', message: 'Member already exists' }],
            }))
            .mockResolvedValueOnce(makeResponse(200, {
                members: [{ id: 'existing_id', name: 'Alice' }],
            }));

        const id = await createGhostMember('existing@example.com', 'Alice');
        expect(id).toBe('existing_id');
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('422 ValidationError → throws with Ghost message', async () => {
        fetchMock.mockResolvedValueOnce(makeResponse(422, {
            errors: [{ type: 'ValidationError', message: 'Validation error, email is invalid' }],
        }));

        await expect(createGhostMember('bad@@email', 'Alice'))
            .rejects.toThrow('Validation error, email is invalid');
    });

    it('422 non-JSON body → throws unknown 422', async () => {
        fetchMock.mockResolvedValueOnce({
            status: 422,
            ok: false,
            json: async () => { throw new SyntaxError('Unexpected token'); },
        } as unknown as Response);

        await expect(createGhostMember('a@b.com', 'Alice'))
            .rejects.toThrow('unknown 422');
    });

    it('422 AlreadyExistsError but getMemberByEmail returns null → throws', async () => {
        fetchMock
            .mockResolvedValueOnce(makeResponse(422, {
                errors: [{ type: 'AlreadyExistsError', message: 'exists' }],
            }))
            .mockResolvedValueOnce(makeResponse(200, { members: [] }));

        await expect(createGhostMember('ghost@example.com', 'Alice'))
            .rejects.toThrow('Ghost member exists but not found by email');
    });
});

describe('createGhostMember — other status codes', () => {
    it('201 success → returns new member ID', async () => {
        fetchMock.mockResolvedValueOnce(makeResponse(201, {
            members: [{ id: 'new_id' }],
        }, true));

        const id = await createGhostMember('new@example.com', 'Bob');
        expect(id).toBe('new_id');
    });

    it('500 → throws with status', async () => {
        fetchMock.mockResolvedValueOnce(makeResponse(500, 'Internal error', false));

        await expect(createGhostMember('a@b.com', 'Alice'))
            .rejects.toThrow('Ghost member create failed: 500');
    });
});

// ─── getMemberTier — tier cache ──────────────────────────────────────────────

const TIER_MEMBER_ID = 'cache-test-member-1';

function makeTierResponse(tier: string) {
    return makeResponse(200, { members: [{ tiers: [{ slug: tier }] }] });
}

describe('getMemberTier — cache', () => {
    afterEach(() => {
        invalidateMemberTierCache(TIER_MEMBER_ID);
        jest.restoreAllMocks();
    });
    it('premier appel → fetch Ghost + résultat en cache', async () => {
        fetchMock.mockResolvedValue(makeTierResponse('lecteur'));

        const tier = await getMemberTier(TIER_MEMBER_ID);

        expect(tier).toBe('lecteur');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('deuxième appel même memberId → cache hit, 0 fetch supplémentaire', async () => {
        fetchMock.mockResolvedValue(makeTierResponse('lecteur'));

        await getMemberTier(TIER_MEMBER_ID);
        fetchMock.mockClear();
        const tier = await getMemberTier(TIER_MEMBER_ID);

        expect(tier).toBe('lecteur');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('cache expiré (Date.now avancé 15 min+1) → refetch', async () => {
        fetchMock.mockResolvedValue(makeTierResponse('lecteur'));
        await getMemberTier(TIER_MEMBER_ID);
        fetchMock.mockClear();

        const oneMinMs = 1 * 60 * 1000;
        jest.spyOn(Date, 'now').mockReturnValue(Date.now() + oneMinMs + 1);

        fetchMock.mockResolvedValue(makeTierResponse('intime'));
        const tier = await getMemberTier(TIER_MEMBER_ID);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(tier).toBe('intime');
    });

    it('invalidateMemberTierCache → prochain appel refetch', async () => {
        fetchMock.mockResolvedValue(makeTierResponse('lecteur'));
        await getMemberTier(TIER_MEMBER_ID);
        fetchMock.mockClear();

        invalidateMemberTierCache(TIER_MEMBER_ID);
        fetchMock.mockResolvedValue(makeTierResponse('collector'));
        const tier = await getMemberTier(TIER_MEMBER_ID);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(tier).toBe('collector');
    });

    it('fetch throw → exception propagée, rien en cache (prochain appel refetch)', async () => {
        fetchMock.mockRejectedValueOnce(new Error('Ghost down'));

        await expect(getMemberTier(TIER_MEMBER_ID)).rejects.toThrow('Ghost down');

        fetchMock.mockResolvedValue(makeTierResponse('lecteur'));
        const tier = await getMemberTier(TIER_MEMBER_ID);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(tier).toBe('lecteur');
    });
});

// ─── updateGhostMemberTier ───────────────────────────────────────────────────

describe('updateGhostMemberTier', () => {
    afterEach(() => {
        invalidateGhostTiersCache();
        jest.restoreAllMocks();
    });

    function makeTiersResponse(tiers: Array<{ id: string; slug: string }>) {
        return makeResponse(200, { tiers });
    }

    it('tier non-free → fetch tiers, PUT avec tier id correct', async () => {
        fetchMock
            .mockResolvedValueOnce(makeTiersResponse([
                { id: 'tier_id_lecteur', slug: 'lecteur' },
                { id: 'tier_id_intime', slug: 'intime' },
            ]))
            .mockResolvedValueOnce(makeResponse(200, {}));

        await updateGhostMemberTier('member_1', 'lecteur');

        const putCall = fetchMock.mock.calls[1];
        expect(putCall[0]).toContain('/ghost/api/admin/members/member_1/');
        const body = JSON.parse((putCall[1] as RequestInit).body as string);
        expect(body).toEqual({ members: [{ tiers: [{ id: 'tier_id_lecteur' }] }] });
    });

    it('tier free → PUT avec tiers vide, pas de fetch tiers', async () => {
        fetchMock.mockResolvedValueOnce(makeResponse(200, {}));

        await updateGhostMemberTier('member_2', 'free');

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const putCall = fetchMock.mock.calls[0];
        const body = JSON.parse((putCall[1] as RequestInit).body as string);
        expect(body).toEqual({ members: [{ tiers: [] }] });
    });

    it('slug inconnu dans tiers Ghost → throw', async () => {
        fetchMock.mockResolvedValueOnce(makeTiersResponse([{ id: 'tier_id_lecteur', slug: 'lecteur' }]));

        await expect(updateGhostMemberTier('member_3', 'collector'))
            .rejects.toThrow('Ghost tier not found for slug: collector');
    });

    it('Ghost PUT erreur → throw', async () => {
        fetchMock
            .mockResolvedValueOnce(makeTiersResponse([{ id: 'tier_id_lecteur', slug: 'lecteur' }]))
            .mockResolvedValueOnce(makeResponse(500, {}, false));

        await expect(updateGhostMemberTier('member_4', 'lecteur'))
            .rejects.toThrow('Ghost member tier update failed: 500');
    });

    it('cache tiers — deuxième appel non-free ne refetch pas les tiers', async () => {
        fetchMock
            .mockResolvedValueOnce(makeTiersResponse([{ id: 'tier_id_lecteur', slug: 'lecteur' }]))
            .mockResolvedValue(makeResponse(200, {}));

        await updateGhostMemberTier('member_5', 'lecteur');
        fetchMock.mockClear();
        fetchMock.mockResolvedValue(makeResponse(200, {}));

        await updateGhostMemberTier('member_6', 'lecteur');

        // seul le PUT, pas de GET tiers
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(fetchMock.mock.calls[0][0]).toContain('/ghost/api/admin/members/member_6/');
    });

    it('invalidateGhostTiersCache → prochain appel refetch tiers', async () => {
        fetchMock
            .mockResolvedValueOnce(makeTiersResponse([{ id: 'tier_id_lecteur', slug: 'lecteur' }]))
            .mockResolvedValueOnce(makeResponse(200, {}));
        await updateGhostMemberTier('member_7', 'lecteur');
        fetchMock.mockClear();

        invalidateGhostTiersCache();

        fetchMock
            .mockResolvedValueOnce(makeTiersResponse([{ id: 'tier_id_lecteur', slug: 'lecteur' }]))
            .mockResolvedValueOnce(makeResponse(200, {}));
        await updateGhostMemberTier('member_8', 'lecteur');

        expect(fetchMock).toHaveBeenCalledTimes(2); // GET tiers + PUT member
    });
});
