import express, { Router } from 'express';
import logging from '@tryghost/logging';
import config from './config';
import paymentsWebhooks from './payments/webhooks/index';
import purchasesRouter from './purchases/index';
import fulfillmentRouter from './purchases/fulfillment/index';
import downloadsRouter from './downloads/index';
import captureRouter from './capture/index';
import audioRouter from './audio/index';
import chatbotRouter from './chatbot/index';
import affiliatesRouter from './affiliates/index';
import voiceChatRouter from './voice-chat/index';
import imageGenRouter from './image-gen/index';
import membersRouter from './members/index';
import ghostWebhookRouter from './members/ghost-webhook';

function validateEnv(): void {
    if (!process.env.GHOST_API_URL) {
        throw new Error('GHOST_API_URL is required');
    }
    if (!process.env.SITE_URL) {
        throw new Error('SITE_URL is required');
    }
    if (!process.env.GHOST_ADMIN_API_KEY || !process.env.GHOST_ADMIN_API_KEY.includes(':')) {
        throw new Error('GHOST_ADMIN_API_KEY is required and must be in id:secret format');
    }
    if (config.features.downloads) {
        if (!process.env.DOWNLOAD_SECRET) {
            throw new Error('DOWNLOAD_SECRET is required when DOWNLOADS_ENABLED=true');
        }
        if (process.env.DOWNLOAD_SECRET.length < 32) {
            throw new Error('DOWNLOAD_SECRET must be at least 32 characters');
        }
    }
}
validateEnv();
logging.info(`[platform] features: ${Object.entries(config.features).map(([k, v]) => `${k}=${String(v)}`).join(' ')}`);

const router: Router = express.Router();

router.get('/health', (_req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

// Phase 1 — commerce (all guarded by feature flags)
if (config.features.subscriptions) {
    router.use('/webhooks/payment', paymentsWebhooks);
}
if (config.features.purchases) {
    router.use('/shop', purchasesRouter);
    router.use('/webhooks/fulfillment', fulfillmentRouter);
}

if (config.features.downloads) {
    router.use('/downloads', downloadsRouter);
}

router.use('/capture', captureRouter);
router.use('/members', membersRouter);
router.use('/webhooks/ghost', ghostWebhookRouter);

// Phase 2
router.use('/audio', audioRouter);
router.use('/chat', chatbotRouter);

// Phase 3 & 4
if (config.features.affiliates) {
    router.use('/affiliates', affiliatesRouter);
}
router.use('/voice', voiceChatRouter);
router.use('/image-gen', imageGenRouter);

export default router;
