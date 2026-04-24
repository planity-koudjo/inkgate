const express = require('express');
const router = express.Router();

// Phase 1
router.use('/webhooks/payment', require('./payments/webhooks'));
router.use('/shop', require('./purchases'));

// Phase 2
router.use('/audio', require('./audio'));
router.use('/chat', require('./chatbot'));

// Phase 3 & 4
router.use('/affiliates', require('./affiliates'));
router.use('/voice', require('./voice-chat'));
router.use('/image-gen', require('./image-gen'));

module.exports = router;
