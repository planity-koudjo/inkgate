import { createMollieClient, SequenceType } from '@mollie/api-client';
import type { MollieClient, Payment, Subscription } from '@mollie/api-client';
import type { Request } from 'express';
import { PaymentProviderBase, TIER_AMOUNTS, TIERS } from '../base';
import type { Tier, Member, Product, SubscriptionResult, PaymentResult, SubscriptionStatus } from '../base';

export class MollieProvider extends PaymentProviderBase {
    private client: MollieClient;

    constructor() {
        super();
        const key = process.env.MOLLIE_API_KEY;
        if (!key) throw new Error('MOLLIE_API_KEY is not configured');
        this.client = createMollieClient({ apiKey: key });
    }

    async createSubscription(tier: string, member: Member): Promise<SubscriptionResult> {
        if (!TIERS.includes(tier as Tier)) throw new Error(`Unknown tier: ${tier}`);
        const amount = TIER_AMOUNTS[tier as Tier];

        const payment = await this.client.payments.create({
            amount: { currency: 'EUR', value: amount },
            description: `Abonnement ${tier} — ${process.env.SITE_NAME ?? 'Inkgate'}`,
            redirectUrl: `${process.env.SITE_URL}/merci`,
            webhookUrl: `${process.env.SITE_URL}/platform/webhooks/payment/mollie`,
            sequenceType: SequenceType.first,
            metadata: { tier, member_id: member.id, member_email: member.email }
        });

        const checkoutUrl = payment.getCheckoutUrl();
        if (!checkoutUrl) throw new Error(`Mollie payment ${payment.id} has no checkout URL`);
        return { checkoutUrl, paymentId: payment.id };
    }

    async cancelSubscription(subscriptionId: string): Promise<Subscription> {
        const parts = subscriptionId.split(':');
        if (parts.length !== 2) throw new Error(`Invalid Mollie subscriptionId format: ${subscriptionId}`);
        const [customerId, subId] = parts;
        return this.client.customerSubscriptions.cancel(subId, { customerId });
    }

    async createOneTimePayment(product: Product, amount: string | number, metadata: Record<string, string>): Promise<PaymentResult> {
        const payment = await this.client.payments.create({
            amount: { currency: 'EUR', value: Number(amount).toFixed(2) },
            description: product.name,
            redirectUrl: `${process.env.SITE_URL}/merci`,
            webhookUrl: `${process.env.SITE_URL}/platform/webhooks/payment/mollie`,
            metadata
        });

        const checkoutUrl = payment.getCheckoutUrl();
        if (!checkoutUrl) throw new Error(`Mollie payment ${payment.id} has no checkout URL`);
        return { checkoutUrl, paymentId: payment.id };
    }

    async verifyWebhook(req: Request): Promise<Payment> {
        const id = (req.body as { id?: string })?.id;
        if (!id) throw new Error('Missing payment id in Mollie webhook');
        return this.client.payments.get(id);
    }

    async getSubscriptionStatus(id: string): Promise<SubscriptionStatus> {
        const parts = id.split(':');
        if (parts.length !== 2) throw new Error(`Invalid Mollie subscriptionId format: ${id}`);
        const [customerId, subId] = parts;
        const sub = await this.client.customerSubscriptions.get(subId, { customerId });
        return {
            id: `${customerId}:${subId}`,
            status: sub.status,
            tier: (sub.metadata as Record<string, string> | undefined)?.tier ?? null,
            currentPeriodEnd: sub.nextPaymentDate ? new Date(sub.nextPaymentDate) : null
        };
    }
}
