import Stripe from 'stripe';
import type { Request } from 'express';
import { PaymentProviderBase } from '../base';
import type { Member, Product, SubscriptionResult, PaymentResult, SubscriptionStatus } from '../base';

const PRICE_IDS: Record<string, string> = {
    lecteur: process.env.STRIPE_PRICE_LECTEUR ?? '',
    intime: process.env.STRIPE_PRICE_INTIME ?? '',
    collector: process.env.STRIPE_PRICE_COLLECTOR ?? ''
};

export class StripeProvider extends PaymentProviderBase {
    private stripe: Stripe;

    constructor() {
        super();
        this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? '');
    }

    async createSubscription(tier: string, member: Member): Promise<SubscriptionResult> {
        const priceId = PRICE_IDS[tier];
        if (!priceId) throw new Error(`Unknown tier: ${tier}`);

        const customers = await this.stripe.customers.list({ email: member.email, limit: 1 });
        const customer = customers.data[0] ?? await this.stripe.customers.create({
            email: member.email,
            metadata: { ghost_member_id: member.id }
        });

        const session = await this.stripe.checkout.sessions.create({
            customer: customer.id,
            mode: 'subscription',
            line_items: [{ price: priceId, quantity: 1 }],
            success_url: `${process.env.SITE_URL}/merci?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.SITE_URL}/#tarifs`,
            metadata: { tier, ghost_member_id: member.id }
        });

        return { checkoutUrl: session.url ?? '', sessionId: session.id };
    }

    async cancelSubscription(subscriptionId: string): Promise<Stripe.Response<Stripe.Subscription>> {
        return this.stripe.subscriptions.cancel(subscriptionId);
    }

    async createOneTimePayment(product: Product, amount: string | number, metadata: Record<string, string>): Promise<PaymentResult> {
        const session = await this.stripe.checkout.sessions.create({
            mode: 'payment',
            line_items: [{
                price_data: {
                    currency: 'eur',
                    product_data: { name: product.name },
                    unit_amount: Math.round(Number(amount) * 100)
                },
                quantity: 1
            }],
            success_url: `${process.env.SITE_URL}/merci?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.SITE_URL}/boutique`,
            metadata
        });

        return { checkoutUrl: session.url ?? '', paymentId: session.id };
    }

    verifyWebhook(req: Request): Stripe.Event {
        const sig = req.headers['stripe-signature'] as string;
        return this.stripe.webhooks.constructEvent(
            req.body as Buffer,
            sig,
            process.env.STRIPE_WEBHOOK_SECRET ?? ''
        );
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
