import { BrevoClient } from '@getbrevo/brevo';
import logging from '@tryghost/logging';

let _client: BrevoClient | null = null;
function client(): BrevoClient {
    if (!_client) _client = new BrevoClient({ apiKey: process.env.BREVO_API_KEY! });
    return _client;
}

export interface SendEmailParams {
    to: { email: string; name?: string };
    subject: string;
    html: string;
}

export async function sendEmail(params: SendEmailParams): Promise<void> {
    if (!process.env.BREVO_API_KEY) {
        logging.warn('[email] BREVO_API_KEY not set — skipping send');
        return;
    }

    try {
        await client().transactionalEmails.sendTransacEmail({
            sender:      { email: process.env.BREVO_FROM_EMAIL ?? 'noreply@inkgate.fr', name: process.env.BREVO_FROM_NAME ?? 'Inkgate' },
            to:          [params.to],
            subject:     params.subject,
            htmlContent: params.html,
        });
        logging.info(`[email] sent to=${params.to.email} subject="${params.subject}"`);
    } catch (err: unknown) {
        logging.error(`[email] send failed to=${params.to.email}: ${(err as Error).message}`);
        throw err;
    }
}
