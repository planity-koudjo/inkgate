import express, { Router, Request, Response } from 'express';
import logging from '@tryghost/logging';
import { createCheckout } from './checkout';
import type { PurchaseProduct, PurchaseCustomer } from './checkout';

const router: Router = express.Router();

router.post('/checkout', express.json(), async (req: Request, res: Response) => {
    const { product, customer } = req.body as { product: PurchaseProduct; customer: PurchaseCustomer };

    if (!product?.type || !product?.fulfiller || !product?.title || !product?.priceEur) {
        return res.status(400).json({ error: 'Missing product fields' });
    }
    if (!customer?.name || !customer?.email || !customer?.address?.line1) {
        return res.status(400).json({ error: 'Missing customer fields' });
    }
    if (product.fulfiller === 'bookvault' && !product.isbn) {
        return res.status(400).json({ error: 'isbn required for bookvault' });
    }
    if (product.fulfiller === 'printful' && (!product.variantId || !product.printFileUrl)) {
        return res.status(400).json({ error: 'variantId and printFileUrl required for printful' });
    }

    try {
        const result = await createCheckout(product, customer);
        return res.json(result);
    } catch (err: unknown) {
        logging.error(`[purchases] checkout error: ${(err as Error).message}`);
        return res.status(500).json({ error: 'Checkout failed' });
    }
});

export default router;
