import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import logging from '@tryghost/logging';
import { createGhostMember, getMemberByEmail, updateGhostName, sendMagicLink } from '../lib/ghost-client';
import { verifyGhostMemberJWT } from '../downloads/jwt';
import * as pseudoRepo from './pseudo-repo';
import { isValidEmail } from '../lib/validation';

const signupLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
    skip: () => process.env.NODE_ENV === 'test',
});

const pseudoAvailLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
    skip: () => process.env.NODE_ENV === 'test',
});

const patchPseudoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
    skip: () => process.env.NODE_ENV === 'test',
});

const PSEUDO_REGEX = /^[a-zA-Z0-9_]{3,30}$/;

function normalizePseudo(raw: string): string {
    return raw.toLowerCase().trim();
}

const router: Router = express.Router();
router.use(express.json());

// POST /platform/members/signup
router.post('/signup', signupLimiter, async (req, res) => {
    const { email, pseudo: rawPseudo } = (req.body as { email?: string; pseudo?: string } | undefined) ?? {};

    if (!email || !isValidEmail(email)) {
        return res.status(422).json({ error: 'Invalid email' });
    }
    if (!rawPseudo || typeof rawPseudo !== 'string') {
        return res.status(422).json({ error: 'Pseudo is required' });
    }
    const pseudo = normalizePseudo(rawPseudo);
    if (!PSEUDO_REGEX.test(pseudo)) {
        return res.status(422).json({ error: 'Pseudo must be 3–30 characters: letters, numbers, underscore' });
    }

    try {
        const takenRow = await pseudoRepo.getByPseudo(pseudo);

        // Get or create Ghost member
        const existingMember = await getMemberByEmail(email);

        if (existingMember) {
            const existingPseudo = await pseudoRepo.getByMemberId(existingMember.id);

            if (existingPseudo) {
                if (existingPseudo.pseudo !== pseudo) {
                    // Account exists with different pseudo — cannot change via signup
                    return res.status(422).json({ error: 'Account already exists. Sign in to change your pseudo.' });
                }
                // Idempotent — same pseudo, just resend magic link
                await sendMagicLink(email, 'signin');
                return res.status(201).json({ ok: true });
            }

            // Member exists but has no pseudo yet (orphan) — check availability then assign
            if (takenRow) {
                return res.status(409).json({ error: 'Pseudo already taken' });
            }
            try {
                await pseudoRepo.insert(existingMember.id, pseudo);
            } catch (err: unknown) {
                if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
                    return res.status(409).json({ error: 'Pseudo already taken' });
                }
                throw err;
            }
            await updateGhostName(existingMember.id, pseudo).catch((err: unknown) => {
                logging.warn(`[members] Ghost name sync failed for ${existingMember.id}: ${(err as Error).message}`);
            });
            await sendMagicLink(email, 'signin');
            return res.status(201).json({ ok: true });
        }

        // New member — check availability then create
        if (takenRow) {
            return res.status(409).json({ error: 'Pseudo already taken' });
        }
        const memberId = await createGhostMember(email, pseudo);
        try {
            await pseudoRepo.insert(memberId, pseudo);
        } catch (err: unknown) {
            if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'Pseudo already taken' });
            }
            throw err;
        }
        await sendMagicLink(email, 'signup');
        return res.status(201).json({ ok: true });

    } catch (err: unknown) {
        logging.error(`[members] signup error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Internal error' });
    }
});

// GET /platform/members/pseudo-available?pseudo=xxx
router.get('/pseudo-available', pseudoAvailLimiter, async (req, res) => {
    const rawPseudo = req.query['pseudo'];
    if (typeof rawPseudo !== 'string') {
        return res.json({ available: false });
    }
    const pseudo = normalizePseudo(rawPseudo);
    if (!PSEUDO_REGEX.test(pseudo)) {
        return res.json({ available: false });
    }
    try {
        const row = await pseudoRepo.getByPseudo(pseudo);
        return res.json({ available: row === null });
    } catch (err: unknown) {
        logging.error(`[members] pseudo-available error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Internal error' });
    }
});

// GET /platform/members/pseudo  (auth: Ghost member JWT)
router.get('/pseudo', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing auth' });
    }
    let memberId: string;
    try {
        const payload = await verifyGhostMemberJWT(authHeader.slice(7));
        memberId = payload.sub;
    } catch {
        return res.status(401).json({ error: 'Authentication failed' });
    }
    try {
        const row = await pseudoRepo.getByMemberId(memberId);
        if (!row) return res.status(404).json({ error: 'No pseudo found' });
        return res.json({ pseudo: row.pseudo });
    } catch (err: unknown) {
        logging.error(`[members] get pseudo error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Internal error' });
    }
});

// PATCH /platform/members/pseudo  (auth: Ghost member JWT)
router.patch('/pseudo', patchPseudoLimiter, async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing auth' });
    }
    const { pseudo: rawPseudo } = (req.body as { pseudo?: string } | undefined) ?? {};
    if (!rawPseudo || typeof rawPseudo !== 'string') {
        return res.status(422).json({ error: 'Pseudo is required' });
    }
    const pseudo = normalizePseudo(rawPseudo);
    if (!PSEUDO_REGEX.test(pseudo)) {
        return res.status(422).json({ error: 'Pseudo must be 3–30 characters: letters, numbers, underscore' });
    }

    let memberId: string;
    try {
        const payload = await verifyGhostMemberJWT(authHeader.slice(7));
        memberId = payload.sub;
    } catch {
        return res.status(401).json({ error: 'Authentication failed' });
    }

    try {
        const taken = await pseudoRepo.getByPseudo(pseudo);
        if (taken && taken.member_id !== memberId) {
            return res.status(409).json({ error: 'Pseudo already taken' });
        }

        let affected: number;
        try {
            affected = await pseudoRepo.updatePseudo(memberId, pseudo);
        } catch (err: unknown) {
            if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'Pseudo already taken' });
            }
            throw err;
        }
        if (affected === 0) {
            // No existing pseudo (orphan member) — insert instead of update
            try {
                await pseudoRepo.insert(memberId, pseudo);
            } catch (err: unknown) {
                if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
                    return res.status(409).json({ error: 'Pseudo already taken' });
                }
                throw err;
            }
            await updateGhostName(memberId, pseudo).catch((err: unknown) => {
                logging.warn(`[members] Ghost name sync failed for ${memberId}: ${(err as Error).message}`);
            });
            return res.json({ pseudo });
        }

        await updateGhostName(memberId, pseudo).catch((err: unknown) => {
            logging.warn(`[members] Ghost name sync failed for ${memberId}: ${(err as Error).message}`);
        });

        return res.json({ pseudo });
    } catch (err: unknown) {
        logging.error(`[members] patch pseudo error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Internal error' });
    }
});

export default router;
