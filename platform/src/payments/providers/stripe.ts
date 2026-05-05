import Stripe from 'stripe';
import type { Request } from 'express';
import { PaymentProviderBase, TIERS } from '../base';
import type { Tier, Member, Product, SubscriptionResult, PaymentResult, SubscriptionStatus } from '../base';

const CHECKOUT_MODE = {
    SUBSCRIPTION: 'subscription',
    PAYMENT: 'payment',
} as const;

const PRICE_IDS: Record<Tier, string> = {
    lecteur: process.env.STRIPE_PRICE_LECTEUR ?? '',
    intime: process.env.STRIPE_PRICE_INTIME ?? '',
    collector: process.env.STRIPE_PRICE_COLLECTOR ?? ''
};

const checkoutUrls = () => ({
    subscription: {
        success_url: `${process.env.SITE_URL}/merci?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.SITE_URL}/#tarifs`,
    },
    payment: {
        success_url: `${process.env.SITE_URL}/merci?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.SITE_URL}/boutique`,
    },
});

export class StripeProvider extends PaymentProviderBase {
    private stripe: Stripe;

    constructor() {
        super();
        const key = process.env.STRIPE_SECRET_KEY;
        if (!key) throw new Error('STRIPE_SECRET_KEY is not configured');
        this.stripe = new Stripe(key);
    }

    async createSubscription(tier: string, member: Member): Promise<SubscriptionResult> {
        if (!TIERS.includes(tier as Tier)) throw new Error(`Unknown tier: ${tier}`);
        const priceId = PRICE_IDS[tier as Tier];
        if (!priceId) throw new Error(`Stripe price ID not configured for tier: ${tier}`);

        const customers = await this.stripe.customers.list({ email: member.email, limit: 1 });
        const customer = customers.data[0] ?? await this.stripe.customers.create({
            email: member.email,
            metadata: { ghost_member_id: member.id }
        });

        const session = await this.stripe.checkout.sessions.create({
            customer: customer.id,
            mode: CHECKOUT_MODE.SUBSCRIPTION,
            line_items: [{ price: priceId, quantity: 1 }],
            ...checkoutUrls().subscription,
            metadata: { tier, ghost_member_id: member.id },
            subscription_data: { metadata: { tier, ghost_member_id: member.id, email: member.email } },
        });

        if (!session.url) throw new Error(`Stripe checkout session ${session.id} has no URL`);
        return { checkoutUrl: session.url, sessionId: session.id };
    }

    async cancelSubscription(subscriptionId: string): Promise<Stripe.Response<Stripe.Subscription>> {
        return this.stripe.subscriptions.cancel(subscriptionId);
    }

    async createOneTimePayment(product: Product, amount: string | number, metadata: Record<string, string>): Promise<PaymentResult> {
        const session = await this.stripe.checkout.sessions.create({
            mode: CHECKOUT_MODE.PAYMENT,
            line_items: [{
                price_data: {
                    currency: 'eur',
                    product_data: { name: product.name },
                    unit_amount: Math.round(Number(amount) * 100)
                },
                quantity: 1
            }],
            ...checkoutUrls().payment,
            metadata
        });

        if (!session.url) throw new Error(`Stripe checkout session ${session.id} has no URL`);
        return { checkoutUrl: session.url, paymentId: session.id };
    }

    verifyWebhook(req: Request): Stripe.Event {
        const secret = process.env.STRIPE_WEBHOOK_SECRET;
        if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
        const sig = req.headers['stripe-signature'] as string;
        return this.stripe.webhooks.constructEvent(req.body as Buffer, sig, secret);
    }

    async getSubscriptionStatus(id: string): Promise<SubscriptionStatus> {
        const sub = await this.stripe.subscriptions.retrieve(id, {
            expand: ['items.data.price']
        });
        const priceItem = sub.items.data[0]?.price as Stripe.Price | string | undefined;
        const priceId = typeof priceItem === 'string' ? priceItem : priceItem?.id;
        const tier = Object.entries(PRICE_IDS).find(([, pid]) => pid === priceId)?.[0] ?? null;
        return {
            id: sub.id,
            status: sub.status,
            tier,
            currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000) : null
        };
    }
}
