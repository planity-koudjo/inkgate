const mockRaw = jest.fn();
const mockDb = Object.assign(jest.fn(), { raw: mockRaw });

jest.mock('../db', () => ({ db: mockDb }));

import { claimEvent } from '../dedup';

beforeEach(() => {
    jest.clearAllMocks();
});

describe('claimEvent', () => {
    it('returns true when INSERT IGNORE affects 1 row (new event)', async () => {
        mockRaw.mockResolvedValue([{ affectedRows: 1 }]);
        expect(await claimEvent('evt_new')).toBe(true);
        expect(mockRaw).toHaveBeenCalledWith(
            'INSERT IGNORE INTO platform_webhook_dedup (event_id) VALUES (?)',
            ['evt_new'],
        );
    });

    it('returns false when INSERT IGNORE affects 0 rows (already claimed)', async () => {
        mockRaw.mockResolvedValue([{ affectedRows: 0 }]);
        expect(await claimEvent('evt_dup')).toBe(false);
    });

    it('two different ids: each gets own INSERT IGNORE call', async () => {
        mockRaw.mockResolvedValue([{ affectedRows: 1 }]);
        await claimEvent('id_a');
        await claimEvent('id_b');
        expect(mockRaw).toHaveBeenCalledTimes(2);
        expect(mockRaw).toHaveBeenNthCalledWith(1, expect.any(String), ['id_a']);
        expect(mockRaw).toHaveBeenNthCalledWith(2, expect.any(String), ['id_b']);
    });
});
