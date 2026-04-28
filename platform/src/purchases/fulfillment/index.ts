import express, { Router, Request, Response } from 'express';
import logging from '@tryghost/logging';
import { safeCompare } from '../../lib/safe-compare';
import { handleBookvaultWebhook } from './bookvault';
import { handlePrintfulWebhook } from './printful';

const router: Router = express.Router();

function checkToken(req: Request, res: Response): boolean {
    const token = process.env.FULFILLMENT_WEBHOOK_TOKEN;
    if (!token) {
        logging.warn('[fulfillment] FULFILLMENT_WEBHOOK_TOKEN not set — rejecting webhook');
        res.status(401).json({ error: 'Webhooks not configured' });
        return false;
    }
    if (!safeCompare(String(req.query['token'] ?? ''), token)) {
        res.status(401).json({ error: 'Invalid token' });
        return false;
    }
    return true;
}

router.post('/bookvault', express.json(), async (req: Request, res: Response) => {
    if (!checkToken(req, res)) return;
    try {
        const result = await handleBookvaultWebhook(req.body);
        return res.json({ ok: true, ...result });
    } catch (err: unknown) {
        logging.error(`[fulfillment] Bookvault handler error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Handler error' });
    }
});

router.post('/printful', express.json(), async (req: Request, res: Response) => {
    if (!checkToken(req, res)) return;
    try {
        const result = await handlePrintfulWebhook(req.body);
        return res.json({ ok: true, ...result });
    } catch (err: unknown) {
        logging.error(`[fulfillment] Printful handler error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Handler error' });
    }
});

export default router;
