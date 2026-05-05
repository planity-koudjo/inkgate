import express, { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import logging from '@tryghost/logging';
import config from '../config';
import { createCheckout } from './checkout';
import type { PurchaseProduct, PurchaseCustomer } from './checkout';
import * as orderRepo from './order-repo';
import { ALLOWED_FULFILLERS } from './fulfillment/trigger';
import { isValidEmail } from '../lib/validation';

const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, try again later' },
    skip: () => process.env.NODE_ENV === 'test',
});

const router: Router = express.Router();

router.post('/checkout', checkoutLimiter, express.json(), async (req: Request, res: Response) => {
    const { product, customer } = req.body as { product: PurchaseProduct; customer: PurchaseCustomer };

    if (!product?.type || !product?.fulfiller || !product?.title || !product?.priceEur) {
        return res.status(400).json({ error: 'Missing product fields' });
    }
    if (!ALLOWED_FULFILLERS.includes(product.fulfiller as typeof ALLOWED_FULFILLERS[number])) {
        return res.status(400).json({ error: `fulfiller must be one of: ${ALLOWED_FULFILLERS.join(', ')}` });
    }
    if (typeof product.priceEur !== 'number' || product.priceEur <= 0) {
        return res.status(400).json({ error: 'priceEur must be a positive number' });
    }
    if (!customer?.name || !customer?.email || !customer?.address?.line1) {
        return res.status(400).json({ error: 'Missing customer fields' });
    }
    if (!isValidEmail(customer.email)) {
        return res.status(400).json({ error: 'Invalid customer email' });
    }
    if (!customer.address.city || !customer.address.country || !customer.address.zip) {
        return res.status(400).json({ error: 'Missing customer address fields' });
    }
    if (product.fulfiller === 'bookvault' && !product.isbn) {
        return res.status(400).json({ error: 'isbn required for bookvault' });
    }
    if (product.fulfiller === 'printful' && (!product.variantId || !product.printFileUrl)) {
        return res.status(400).json({ error: 'variantId and printFileUrl required for printful' });
    }
    if (product.fulfiller === 'printful' && product.printFileUrl && !product.printFileUrl.startsWith('https://')) {
        return res.status(400).json({ error: 'printFileUrl must use https://' });
    }

    try {
        const result = await createCheckout(product, customer);
        await orderRepo.createOrder({
            paymentId: result.paymentId,
            paymentProvider: config.payment.provider,
            fulfillmentProvider: product.fulfiller,
            amountEurCents: Math.round(product.priceEur * 100),
            email: customer.email,
            metadata: {
                product_title: product.title,
                isbn: product.isbn,
                variant_id: product.variantId,
                address: customer.address,
            },
        });
        return res.json(result);
    } catch (err: unknown) {
        logging.error(`[purchases] checkout error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Checkout failed' });
    }
});

export default router;
