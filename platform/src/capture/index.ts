import express, { Router, Request, Response } from 'express';
import logging from '@tryghost/logging';
import { createGhostMember } from './ghost';
import { addToMailerLite } from './mailerlite';

const router: Router = express.Router();

router.post('/', express.json(), async (req: Request, res: Response) => {
    const { email, name = '', groupId } = req.body as {
        email?: string;
        name?: string;
        groupId?: string;
    };

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Valid email required' });
    }

    try {
        await Promise.all([
            createGhostMember(email, name, [{ name: 'inline-capture' }]),
            addToMailerLite(email, name, groupId),
        ]);
        logging.info(`[capture] captured email=${email}`);
        return res.json({ ok: true });
    } catch (err: unknown) {
        logging.error(`[capture] error email=${email} ${(err as Error).message}`);
        return res.status(500).json({ error: 'Capture failed' });
    }
});

export default router;
