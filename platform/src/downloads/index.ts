import express, { Router, Request, Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import logging from '@tryghost/logging';
import { safeCompare } from '../lib/safe-compare';
import { validate as isUUID, v4 as uuidv4 } from 'uuid';
import { uploadToR2, getFileMetadata, streamFromR2 } from './r2';
import { watermarkPDF } from './watermark';
import { checkAccess, DEFAULT_ACCESS_TYPE, DEFAULT_MIN_TIER, ACCESS_TYPES, VALID_MIN_TIERS, TIER_RANK } from './access';
import type { AccessType } from './access';
import { generateDownloadToken } from './token';
import { verifyGhostMemberJWT } from './jwt';
import { getMemberTier } from '../lib/ghost-client';

const downloadLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
    skip: () => process.env.NODE_ENV === 'test',
});

const router: Router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024 } });

function checkAdminKey(req: Request, res: Response): boolean {
    const key = process.env.PLATFORM_ADMIN_KEY;
    if (!key) {
        res.status(500).json({ error: 'PLATFORM_ADMIN_KEY not configured' });
        return false;
    }
    const provided = req.headers['authorization'] ?? '';
    if (!safeCompare(provided, `Bearer ${key}`)) {
        res.status(401).json({ error: 'Unauthorized' });
        return false;
    }
    return true;
}

// Admin upload
router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
    if (!checkAdminKey(req, res)) return;
    if (!req.file) return res.status(400).json({ error: 'No file provided' });

    const { fileId: rawFileId, minTier = DEFAULT_MIN_TIER, accessType = DEFAULT_ACCESS_TYPE, description = '' } = req.body as {
        fileId?: string;
        minTier?: string;
        accessType?: AccessType;
        description?: string;
    };

    const fileId = rawFileId ? rawFileId : uuidv4();
    if (rawFileId && !isUUID(rawFileId)) return res.status(400).json({ error: 'fileId must be a valid UUID' });

    if (!VALID_MIN_TIERS.includes(minTier as typeof VALID_MIN_TIERS[number])) {
        return res.status(400).json({ error: `minTier must be one of: ${VALID_MIN_TIERS.join(', ')}` });
    }
    if (!ACCESS_TYPES.includes(accessType as typeof ACCESS_TYPES[number])) {
        return res.status(400).json({ error: `accessType must be one of: ${ACCESS_TYPES.join(', ')}` });
    }
    if (description.length > 200) {
        return res.status(400).json({ error: 'description must be ≤ 200 characters' });
    }

    try {
        await uploadToR2(fileId, req.file.buffer, {
            minTier,
            accessType,
            description,
            originalName: req.file.originalname,
        });
        logging.info(`[downloads] uploaded fileId=${fileId} minTier=${minTier} accessType=${accessType}`);
        return res.json({ ok: true, fileId });
    } catch (err: unknown) {
        logging.error(`[downloads] upload error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Upload failed' });
    }
});

// Presign token (short-lived, for client-initiated 2-step download)
router.post('/:fileId/token', downloadLimiter, async (req: Request, res: Response) => {
    const { fileId } = req.params;
    if (!isUUID(fileId)) return res.status(400).json({ error: 'Invalid file ID' });

    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: 'Authorization required' });

    let meta;
    try {
        meta = await getFileMetadata(fileId);
    } catch (err: unknown) {
        logging.error(`[downloads] storage error fileId=${fileId}: ${(err as Error).message}`);
        return res.status(503).json({ error: 'Storage unavailable' });
    }
    if (!meta) return res.status(404).json({ error: 'File not found' });

    if (meta.accessType === 'tier') {
        return res.status(400).json({ error: 'This file does not support token-based access' });
    }

    const raw = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : authHeader;
    try {
        const { sub, email } = await verifyGhostMemberJWT(raw);
        const tier = await getMemberTier(sub);
        const required = TIER_RANK[meta.minTier] ?? 0;
        const actual = TIER_RANK[tier] ?? 0;
        if (actual < required) {
            return res.status(403).json({ error: `Tier ${tier} insufficient, requires ${meta.minTier}` });
        }
        const token = generateDownloadToken(fileId, email, 5 * 60 * 1000);
        logging.info(`[downloads] presign fileId=${fileId} email=${email}`);
        return res.json({ token, email });
    } catch (err: unknown) {
        logging.error(`[downloads] presign auth failed fileId=${fileId}: ${(err as Error).message}`);
        return res.status(401).json({ error: 'Authentication failed' });
    }
});

// Serve download
router.get('/:fileId', downloadLimiter, async (req: Request, res: Response) => {
    const { fileId } = req.params;

    if (!isUUID(fileId)) return res.status(400).json({ error: 'Invalid file ID' });

    const { token, email } = req.query as { token?: string; email?: string };
    const authHeader = req.headers['authorization'];

    let meta;
    try {
        meta = await getFileMetadata(fileId);
    } catch (err: unknown) {
        logging.error(`[downloads] storage error fileId=${fileId}: ${(err as Error).message}`);
        return res.status(503).json({ error: 'Storage unavailable' });
    }
    if (!meta) return res.status(404).json({ error: 'File not found' });

    const access = await checkAccess({
        fileId,
        minTier: meta.minTier,
        accessType: meta.accessType,
        authHeader,
        tokenParam: token,
        emailParam: email,
    });

    if (!access.granted) {
        logging.warn(`[downloads] access denied fileId=${fileId} reason=${access.reason}`);
        return res.status(403).json({ error: access.reason });
    }

    const maxBytes = Number(process.env.DOWNLOAD_MAX_WATERMARK_BYTES ?? String(100 * 1024 * 1024));
    if (maxBytes > 0 && (meta.sizeBytes ?? 0) > maxBytes) {
        logging.warn(`[downloads] file too large for watermarking fileId=${fileId} size=${meta.sizeBytes}`);
        return res.status(413).json({ error: 'File too large for direct download' });
    }

    try {
        const pdfBytes = await streamFromR2(fileId);
        const watermarked = await watermarkPDF(pdfBytes, access.email);

        logging.info(`[downloads] served fileId=${fileId} email=${access.email} via=${access.via}`);
        const safeName = meta.originalName.replace(/[^\w.-]/g, '_');
        const encodedName = encodeURIComponent(meta.originalName);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"; filename*=UTF-8''${encodedName}`);
        res.setHeader('Content-Length', watermarked.length);
        return res.end(Buffer.from(watermarked));
    } catch (err: unknown) {
        logging.error(`[downloads] serve error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Download failed' });
    }
});

export default router;
