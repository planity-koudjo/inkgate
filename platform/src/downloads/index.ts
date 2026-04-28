import express, { Router, Request, Response } from 'express';
import multer from 'multer';
import logging from '@tryghost/logging';
import { safeCompare } from '../lib/safe-compare';
import { validate as isUUID, v4 as uuidv4 } from 'uuid';
import { uploadToR2, getFileMetadata, streamFromR2 } from './r2';
import { watermarkPDF } from './watermark';
import { checkAccess, DEFAULT_ACCESS_TYPE, DEFAULT_MIN_TIER } from './access';
import type { AccessType } from './access';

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

// Serve download
router.get('/:fileId', async (req: Request, res: Response) => {
    const { fileId } = req.params;

    if (!isUUID(fileId)) return res.status(400).json({ error: 'Invalid file ID' });

    const { token, email } = req.query as { token?: string; email?: string };
    const authHeader = req.headers['authorization'];

    const meta = await getFileMetadata(fileId);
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
