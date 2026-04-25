import { createMollieClient, SequenceType } from '@mollie/api-client';
import type { MollieClient, Payment, Subscription } from '@mollie/api-client';
import type { Request } from 'express';
import { PaymentProviderBase } from '../base';
import type { Member, Product, SubscriptionResult, PaymentResult, SubscriptionStatus } from '../base';

const TIER_AMOUNTS: Record<string, string> = {
    lecteur: '9.00',
    intime: '19.00',
    collector: '39.00'
};

export class MollieProvider extends PaymentProviderBase {
    private client: MollieClient;

    constructor() {
        super();
        this.client = createMollieClient({ apiKey: process.env.MOLLIE_API_KEY ?? '' });
    }

    async createSubscription(tier: string, member: Member): Promise<SubscriptionResult> {
        const amount = TIER_AMOUNTS[tier];
        if (!amount) throw new Error(`Unknown tier: ${tier}`);

        const payment = await this.client.payments.create({
            amount: { currency: 'EUR', value: amount },
            description: `Abonnement ${tier} — inkgate`,
            redirectUrl: `${process.env.SITE_URL}/merci`,
            webhookUrl: `${process.env.SITE_URL}/platform/webhooks/payment/mollie`,
            sequenceType: SequenceType.first,
            metadata: { tier, member_id: member.id, member_email: member.email }
        });

        return { checkoutUrl: payment.getCheckoutUrl() ?? '', paymentId: payment.id };
    }

    async cancelSubscription(subscriptionId: string): Promise<Subscription> {
        const [customerId, subId] = subscriptionId.split(':');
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

        return { checkoutUrl: payment.getCheckoutUrl() ?? '', paymentId: payment.id };
    }

    async verifyWebhook(req: Request): Promise<Payment> {
        const id = (req.body as { id?: string })?.id;
        if (!id) throw new Error('Missing payment id in Mollie webhook');
        return this.client.payments.get(id);
    }

    async getSubscriptionStatus(id: string): Promise<SubscriptionStatus> {
        const [customerId, subId] = id.split(':');
        const sub = await this.client.customerSubscriptions.get(subId, { customerId });
        return {
            id: `${customerId}:${subId}`,
            status: sub.status,
            tier: (sub.metadata as Record<string, string> | undefined)?.tier ?? null,
            currentPeriodEnd: sub.nextPaymentDate ? new Date(sub.nextPaymentDate) : null
        };
    }
}
