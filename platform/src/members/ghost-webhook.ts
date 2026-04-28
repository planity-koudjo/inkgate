import express, { Router } from 'express';
import { createHmac } from 'node:crypto';
import logging from '@tryghost/logging';
import { safeCompare } from '../lib/safe-compare';
import * as pseudoRepo from './pseudo-repo';

function verifyGhostSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
    // Ghost signature format: "sha256=<hex>, t=<timestamp>"
    // Ghost HMAC input: body + timestamp (see webhook-trigger.js line 130)
    const parts = signatureHeader.split(', ');
    const sigPart = parts.find(p => p.startsWith('sha256='));
    const tPart = parts.find(p => p.startsWith('t='));
    if (!sigPart || !tPart) return false;
    const sigHex = sigPart.slice(7);
    const ts = tPart.slice(2);
    const expected = createHmac('sha256', secret).update(`${rawBody}${ts}`).digest('hex');
    return safeCompare(expected, sigHex);
}

const router: Router = express.Router();
router.use(express.raw({ type: 'application/json' }));

router.post('/', async (req, res) => {
    const secret = process.env.GHOST_WEBHOOK_SECRET;
    if (!secret) {
        logging.warn('[members/webhook] GHOST_WEBHOOK_SECRET not set — webhook rejected');
        return res.status(401).json({ error: 'Webhook not configured' });
    }

    const signature = req.headers['x-ghost-signature'];
    if (typeof signature !== 'string' || !verifyGhostSignature(req.body.toString(), signature, secret)) {
        return res.status(401).json({ error: 'Invalid signature' });
    }

    let payload: { member?: { current?: { id?: string } } };
    try {
        payload = JSON.parse(req.body.toString()) as typeof payload;
    } catch {
        return res.status(400).json({ error: 'Invalid JSON' });
    }

    const memberId = payload.member?.current?.id;
    if (memberId) {
        await pseudoRepo.deleteByMemberId(memberId).catch((err: unknown) => {
            logging.error(`[members/webhook] delete pseudo failed for ${memberId}: ${(err as Error).message}`);
        });
        logging.info(`[members/webhook] pseudo released for memberId=${memberId}`);
    }

    return res.status(200).json({ ok: true });
});

export default router;
