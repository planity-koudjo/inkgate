import express, { Router, Request, Response } from 'express';
import logging from '@tryghost/logging';
import { handleStripeWebhook } from './stripe-handler';
import { handleMollieWebhook } from './mollie-handler';
import { getProvider } from '../index';
import { StripeProvider } from '../providers/stripe';
import { MollieProvider } from '../providers/mollie';

const router: Router = express.Router();

// Raw body required for Stripe signature verification — must come before json()
router.post('/stripe', express.raw({ type: 'application/json' }), async (req: Request, res: Response) => {
    const provider = getProvider();
    if (!(provider instanceof StripeProvider)) {
        logging.warn('[payments] Stripe webhook received but active provider is not Stripe');
        return res.status(400).json({ error: 'Provider mismatch' });
    }

    let event;
    try {
        event = provider.verifyWebhook(req);
    } catch (err: unknown) {
        logging.warn(`[payments] Stripe webhook rejected: ${(err as Error).message}`);
        return res.status(400).json({ error: 'Invalid signature' });
    }

    try {
        const result = await handleStripeWebhook(event as Parameters<typeof handleStripeWebhook>[0]);
        return res.json({ ok: true, ...result });
    } catch (err: unknown) {
        logging.error(`[payments] Stripe handler error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Handler error' });
    }
});

router.post('/mollie', express.urlencoded({ extended: false }), async (req: Request, res: Response) => {
    const provider = getProvider();
    if (!(provider instanceof MollieProvider)) {
        logging.warn('[payments] Mollie webhook received but active provider is not Mollie');
        return res.status(400).json({ error: 'Provider mismatch' });
    }

    let payment;
    try {
        payment = await provider.verifyWebhook(req);
    } catch (err: unknown) {
        logging.warn(`[payments] Mollie webhook rejected: ${(err as Error).message}`);
        return res.status(400).json({ error: 'Invalid webhook' });
    }

    try {
        const result = await handleMollieWebhook(payment as Parameters<typeof handleMollieWebhook>[0]);
        return res.json({ ok: true, ...result });
    } catch (err: unknown) {
        logging.error(`[payments] Mollie handler error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Handler error' });
    }
});

export default router;
