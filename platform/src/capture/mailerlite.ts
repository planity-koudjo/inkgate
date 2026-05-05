import logging from '@tryghost/logging';
import { timedFetch } from '../lib/timed-fetch';

const MAILERLITE_API_BASE = process.env.MAILERLITE_API_URL ?? 'https://connect.mailerlite.com/api';

export async function addToMailerLite(email: string, name: string, groupId?: string): Promise<void> {
    const apiKey = process.env.MAILERLITE_API_KEY ?? '';
    if (!apiKey) {
        logging.warn('[mailerlite] MAILERLITE_API_KEY absent — subscriber add skipped');
        return;
    }

    const resolvedGroupId = groupId ?? process.env.MAILERLITE_CAPTURE_GROUP_ID;

    const subscriber: Record<string, unknown> = {
        email,
        fields: { name },
        resubscribe: false,
    };
    if (resolvedGroupId) subscriber['groups'] = [resolvedGroupId];

    const res = await timedFetch(`${MAILERLITE_API_BASE}/subscribers`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(subscriber),
    });

    // 200 = updated, 201 = created, 409 = already subscribed — all OK
    if (res.status !== 200 && res.status !== 201 && res.status !== 409) {
        throw new Error(`MailerLite add subscriber failed: ${res.status} ${await res.text()}`);
    }
}
