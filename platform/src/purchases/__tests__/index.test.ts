import request from 'supertest';
import express from 'express';

jest.mock('@tryghost/logging', () => ({
    __esModule: true,
    default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('../checkout');
jest.mock('../order-repo', () => ({ createOrder: jest.fn().mockResolvedValue('uuid-test') }));

import { createCheckout } from '../checkout';
const mockCreateCheckout = jest.mocked(createCheckout);

import purchasesRouter from '../index';

const app = express();
app.use('/purchases', purchasesRouter);

const validBody = {
    product: {
        type: 'book',
        fulfiller: 'bookvault',
        title: 'My Book',
        priceEur: 19.99,
        isbn: '978-3-16-148410-0',
    },
    customer: {
        name: 'Alice',
        email: 'alice@example.com',
        address: { line1: '1 rue de Rivoli', city: 'Paris', country: 'FR', zip: '75001' },
    },
};

describe('POST /purchases/checkout', () => {
    beforeEach(() => {
        mockCreateCheckout.mockResolvedValue({ checkoutUrl: 'https://pay.example.com/session_123', paymentId: 'cs_test_123' });
    });

    describe('product validation', () => {
        it('missing product.type → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, type: undefined } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/Missing product fields/);
        });

        it('missing product.title → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, title: undefined } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });

        it('priceEur is string → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, priceEur: '19.99' } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/priceEur must be a positive number/);
        });

        it('priceEur is zero → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, priceEur: 0 } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });

        it('priceEur is negative → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, priceEur: -5 } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });

        it('bookvault without isbn → 400', async () => {
            const body = { ...validBody, product: { ...validBody.product, isbn: undefined } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/isbn required/);
        });

        it('printful without variantId → 400', async () => {
            const body = {
                ...validBody,
                product: { ...validBody.product, fulfiller: 'printful', isbn: undefined, printFileUrl: 'http://file' },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/variantId/);
        });

        it('printful without printFileUrl → 400', async () => {
            const body = {
                ...validBody,
                product: { ...validBody.product, fulfiller: 'printful', isbn: undefined, variantId: 42 },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/printFileUrl/);
        });

        it('printful with http printFileUrl → 400', async () => {
            const body = {
                ...validBody,
                product: { ...validBody.product, fulfiller: 'printful', isbn: undefined, variantId: 42, printFileUrl: 'http://file.url/poster.pdf' },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/https/);
        });
    });

    describe('customer validation', () => {
        it('missing customer.name → 400', async () => {
            const body = { ...validBody, customer: { ...validBody.customer, name: undefined } };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/Missing customer fields/);
        });

        it('missing customer.address.line1 → 400', async () => {
            const body = {
                ...validBody,
                customer: { ...validBody.customer, address: { ...validBody.customer.address, line1: undefined } },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });

        it('missing address.city → 400', async () => {
            const body = {
                ...validBody,
                customer: { ...validBody.customer, address: { ...validBody.customer.address, city: undefined } },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(/Missing customer address fields/);
        });

        it('missing address.country → 400', async () => {
            const body = {
                ...validBody,
                customer: { ...validBody.customer, address: { ...validBody.customer.address, country: undefined } },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });

        it('missing address.zip → 400', async () => {
            const body = {
                ...validBody,
                customer: { ...validBody.customer, address: { ...validBody.customer.address, zip: undefined } },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(400);
        });
    });

    describe('happy path', () => {
        it('valid bookvault → 200, calls createCheckout', async () => {
            const res = await request(app).post('/purchases/checkout').send(validBody);
            expect(res.status).toBe(200);
            expect(mockCreateCheckout).toHaveBeenCalledWith(validBody.product, validBody.customer);
        });

        it('valid printful → 200', async () => {
            const body = {
                ...validBody,
                product: {
                    type: 'poster',
                    fulfiller: 'printful',
                    title: 'Poster',
                    priceEur: 29,
                    variantId: 42,
                    printFileUrl: 'https://file.url/poster.pdf',
                },
            };
            const res = await request(app).post('/purchases/checkout').send(body);
            expect(res.status).toBe(200);
        });
    });

    describe('error handling', () => {
        it('createCheckout throws → 500', async () => {
            mockCreateCheckout.mockRejectedValue(new Error('Stripe down'));
            const res = await request(app).post('/purchases/checkout').send(validBody);
            expect(res.status).toBe(500);
            expect(res.body.error).toBe('Checkout failed');
        });
    });
});
