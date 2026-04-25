import logging from '@tryghost/logging';
import type Stripe from 'stripe';

const processed = new Map<string, number>();
const PROCESSED_TTL = 86400000;

export async function handleStripeWebhook(event: Stripe.Event): Promise<Record<string, unknown>> {
    if (processed.has(event.id)) {
        return { skipped: true, eventId: event.id };
    }

    let result: Record<string, unknown>;

    switch (event.type) {
        case 'checkout.session.completed':
            result = await onCheckoutComplete(event.data.object as Stripe.Checkout.Session);
            break;
        case 'customer.subscription.updated':
            result = await onSubscriptionUpdated(event.data.object as Stripe.Subscription);
            break;
        case 'customer.subscription.deleted':
            result = await onSubscriptionDeleted(event.data.object as Stripe.Subscription);
            break;
        case 'invoice.payment_failed':
            result = await onPaymentFailed(event.data.object as Stripe.Invoice);
            break;
        default:
            return { unhandled: true, type: event.type };
    }

    processed.set(event.id, Date.now());
    setTimeout(() => processed.delete(event.id), PROCESSED_TTL);

    return result;
}

async function onCheckoutComplete(session: Stripe.Checkout.Session): Promise<Record<string, unknown>> {
    // TODO: update Ghost member tier, send confirmation via Mailgun
    logging.info(`[payments] checkout.complete session=${session.id} mode=${session.mode}`);
    return { processed: true, type: 'checkout.complete', sessionId: session.id };
}

async function onSubscriptionUpdated(sub: Stripe.Subscription): Promise<Record<string, unknown>> {
    // TODO: sync Ghost member tier from sub.items.data[0].price.id
    logging.info(`[payments] subscription.updated id=${sub.id} status=${sub.status}`);
    return { processed: true, type: 'subscription.updated', id: sub.id };
}

async function onSubscriptionDeleted(sub: Stripe.Subscription): Promise<Record<string, unknown>> {
    // TODO: downgrade Ghost member to free tier
    logging.info(`[payments] subscription.deleted id=${sub.id}`);
    return { processed: true, type: 'subscription.deleted', id: sub.id };
}

async function onPaymentFailed(invoice: Stripe.Invoice): Promise<Record<string, unknown>> {
    // TODO: notify member, start grace period
    logging.info(`[payments] payment.failed invoice=${invoice.id}`);
    return { processed: true, type: 'payment.failed', invoiceId: invoice.id };
}
