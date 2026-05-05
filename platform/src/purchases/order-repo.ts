import { randomUUID } from 'node:crypto';
import { db } from '../lib/db';

export type OrderStatus =
    | 'pending_payment'
    | 'paid'
    | 'fulfillment_sent'
    | 'shipped'
    | 'failed'
    | 'canceled';

export interface OrderRow {
    id: string;
    payment_id: string;
    payment_provider: string;
    fulfillment_provider: string;
    external_order_id: string | null;
    status: string;
    amount_eur_cents: number;
    email: string;
    metadata: unknown;
    created_at: Date;
    updated_at: Date;
}

interface CreateOrderData {
    paymentId: string;
    paymentProvider: string;
    fulfillmentProvider: string;
    amountEurCents: number;
    email: string;
    metadata: Record<string, unknown>;
}

export async function createOrder(data: CreateOrderData): Promise<string> {
    const id = randomUUID();
    await db('platform_orders').insert({
        id,
        payment_id: data.paymentId,
        payment_provider: data.paymentProvider,
        fulfillment_provider: data.fulfillmentProvider,
        amount_eur_cents: data.amountEurCents,
        email: data.email,
        metadata: JSON.stringify(data.metadata),
    });
    return id;
}

export async function updateStatus(paymentId: string, status: OrderStatus): Promise<void> {
    await db('platform_orders')
        .where({ payment_id: paymentId })
        .update({ status, updated_at: db.fn.now() });
}

export async function setExternalOrderId(paymentId: string, externalOrderId: string): Promise<void> {
    await db('platform_orders')
        .where({ payment_id: paymentId })
        .update({ external_order_id: externalOrderId, updated_at: db.fn.now() });
}

export async function getByPaymentId(paymentId: string): Promise<OrderRow | null> {
    const row = await db<OrderRow>('platform_orders').where({ payment_id: paymentId }).first();
    return row ?? null;
}

export async function getByExternalOrderId(fulfillmentProvider: string, externalOrderId: string): Promise<OrderRow | null> {
    const row = await db<OrderRow>('platform_orders')
        .where({ fulfillment_provider: fulfillmentProvider, external_order_id: externalOrderId })
        .first();
    return row ?? null;
}

export async function updateStatusByExternalId(
    fulfillmentProvider: string,
    externalOrderId: string,
    status: OrderStatus,
): Promise<void> {
    await db('platform_orders')
        .where({ fulfillment_provider: fulfillmentProvider, external_order_id: externalOrderId })
        .update({ status, updated_at: db.fn.now() });
}
