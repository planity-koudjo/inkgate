import express, { Router } from 'express';
import paymentsWebhooks from './payments/webhooks/index';
import purchasesRouter from './purchases/index';
import audioRouter from './audio/index';
import chatbotRouter from './chatbot/index';
import affiliatesRouter from './affiliates/index';
import voiceChatRouter from './voice-chat/index';
import imageGenRouter from './image-gen/index';

const router: Router = express.Router();

// Phase 1
router.use('/webhooks/payment', paymentsWebhooks);
router.use('/shop', purchasesRouter);

// Phase 2
router.use('/audio', audioRouter);
router.use('/chat', chatbotRouter);

// Phase 3 & 4
router.use('/affiliates', affiliatesRouter);
router.use('/voice', voiceChatRouter);
router.use('/image-gen', imageGenRouter);

export default router;
