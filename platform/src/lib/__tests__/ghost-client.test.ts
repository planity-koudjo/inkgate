import { createGhostMember } from '../ghost-client';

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
