import { addToMailerLite } from '../mailerlite';

let fetchMock: jest.Mock;

beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    delete process.env.MAILERLITE_API_KEY;
    delete process.env.MAILERLITE_CAPTURE_GROUP_ID;
});

describe('addToMailerLite — no API key', () => {
    it('MAILERLITE_API_KEY absent → early return, fetch not called', async () => {
        await addToMailerLite('a@b.com', 'Alice');
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('addToMailerLite — with API key', () => {
    beforeEach(() => {
        process.env.MAILERLITE_API_KEY = 'test-key';
    });

    it('201 created → resolves', async () => {
        fetchMock.mockResolvedValue({ status: 201, text: async () => '' });
        await expect(addToMailerLite('a@b.com', 'Alice')).resolves.toBeUndefined();
    });

    it('200 updated → resolves', async () => {
        fetchMock.mockResolvedValue({ status: 200, text: async () => '' });
        await expect(addToMailerLite('a@b.com', 'Alice')).resolves.toBeUndefined();
    });

    it('409 already subscribed → resolves', async () => {
        fetchMock.mockResolvedValue({ status: 409, text: async () => '' });
        await expect(addToMailerLite('a@b.com', 'Alice')).resolves.toBeUndefined();
    });

    it('422 → throws', async () => {
        fetchMock.mockResolvedValue({ status: 422, text: async () => 'Unprocessable' });
        await expect(addToMailerLite('a@b.com', 'Alice')).rejects.toThrow('MailerLite add subscriber failed: 422');
    });

    it('groupId param → sent in body', async () => {
        fetchMock.mockResolvedValue({ status: 201, text: async () => '' });
        await addToMailerLite('a@b.com', 'Alice', 'grp_123');

        const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
        expect(body.groups).toEqual(['grp_123']);
    });

    it('no groupId param, MAILERLITE_CAPTURE_GROUP_ID set → uses env group', async () => {
        process.env.MAILERLITE_CAPTURE_GROUP_ID = 'env_grp';
        fetchMock.mockResolvedValue({ status: 201, text: async () => '' });
        await addToMailerLite('a@b.com', 'Alice');

        const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
        expect(body.groups).toEqual(['env_grp']);
    });

    it('no groupId, no env → groups not in body', async () => {
        fetchMock.mockResolvedValue({ status: 201, text: async () => '' });
        await addToMailerLite('a@b.com', 'Alice');

        const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
        expect(body.groups).toBeUndefined();
    });
});
