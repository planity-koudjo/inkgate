import { checkAccess } from '../access';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('../token');
jest.mock('../jwt');
jest.mock('../../lib/ghost-client');

import { verifyDownloadToken } from '../token';
import { verifyGhostMemberJWT } from '../jwt';
import { getMemberTier } from '../../lib/ghost-client';

const mockVerifyToken = jest.mocked(verifyDownloadToken);
const mockVerifyJWT = jest.mocked(verifyGhostMemberJWT);
const mockGetTier = jest.mocked(getMemberTier);

const FILE_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const VALID_JWT = 'Bearer eyvalid.jwt.token';

beforeEach(() => {
    jest.clearAllMocks();
    mockVerifyToken.mockReturnValue(true);
    mockVerifyJWT.mockResolvedValue({ sub: 'member_1', email: 'a@b.com', exp: 9999999999, iat: 0 });
    mockGetTier.mockResolvedValue('lecteur');
});

describe('checkAccess — chemin token (oneshot)', () => {
    it('token valide + accessType=both → { granted: true, via: token }', async () => {
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'both',
            tokenParam: 'tok', emailParam: 'a@b.com',
        });
        expect(result).toMatchObject({ granted: true, via: 'token', email: 'a@b.com' });
        expect(mockVerifyToken).toHaveBeenCalledWith(FILE_ID, 'a@b.com', 'tok');
    });

    it('token invalide + accessType=both → { granted: false }', async () => {
        mockVerifyToken.mockReturnValue(false);
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'both',
            tokenParam: 'bad', emailParam: 'a@b.com',
        });
        expect(result).toMatchObject({ granted: false, reason: 'Invalid or expired download token' });
    });

    it('token présent + accessType=tier → token ignoré, chemin JWT', async () => {
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'tier',
            tokenParam: 'tok', emailParam: 'a@b.com',
            authHeader: VALID_JWT,
        });
        expect(mockVerifyToken).not.toHaveBeenCalled();
        expect(result).toMatchObject({ granted: true, via: 'tier' });
    });
});

describe('checkAccess — chemin JWT (tier)', () => {
    it('JWT valide + tier ≥ minTier → { granted: true, via: tier }', async () => {
        mockGetTier.mockResolvedValue('lecteur');
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'both',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: true, via: 'tier', email: 'a@b.com' });
    });

    it('JWT valide + tier insuffisant (lecteur < intime requis) → denied', async () => {
        mockGetTier.mockResolvedValue('lecteur');
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'intime', accessType: 'tier',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: false });
        expect((result as { reason: string }).reason).toMatch(/insuffi/i);
    });

    it('JWT valide + tier supérieur (collector ≥ intime) → granted', async () => {
        mockGetTier.mockResolvedValue('collector');
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'intime', accessType: 'tier',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: true });
    });

    it('JWT throw → { granted: false, reason: Authentication failed }', async () => {
        mockVerifyJWT.mockRejectedValue(new Error('JWT expired'));
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'tier',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: false, reason: 'Authentication failed' });
    });

    it('accessType=oneshot + JWT uniquement (pas de token) → denied No valid credentials', async () => {
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'oneshot',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: false, reason: 'No valid credentials provided' });
        expect(mockVerifyJWT).not.toHaveBeenCalled();
    });

    it('authHeader sans préfixe Bearer → JWT raw transmis', async () => {
        await checkAccess({
            fileId: FILE_ID, minTier: 'free', accessType: 'tier',
            authHeader: 'rawtoken',
        });
        expect(mockVerifyJWT).toHaveBeenCalledWith('rawtoken');
    });

    it('authHeader avec préfixe Bearer → préfixe retiré', async () => {
        await checkAccess({
            fileId: FILE_ID, minTier: 'free', accessType: 'tier',
            authHeader: 'Bearer mytoken',
        });
        expect(mockVerifyJWT).toHaveBeenCalledWith('mytoken');
    });
});

describe('checkAccess — tier free', () => {
    it('minTier=free + tier=free → granted', async () => {
        mockGetTier.mockResolvedValue('free');
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'free', accessType: 'tier',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: true });
    });

    it('tier inconnu dans TIER_RANK → rank 0 = free, minTier=lecteur → denied', async () => {
        mockGetTier.mockResolvedValue('unknown-tier');
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'tier',
            authHeader: VALID_JWT,
        });
        expect(result).toMatchObject({ granted: false });
    });
});

describe('checkAccess — aucun credential', () => {
    it('pas de token, pas de JWT → denied No valid credentials', async () => {
        const result = await checkAccess({
            fileId: FILE_ID, minTier: 'lecteur', accessType: 'both',
        });
        expect(result).toMatchObject({ granted: false, reason: 'No valid credentials provided' });
    });
});
