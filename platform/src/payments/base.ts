import type { Request } from 'express';

export const TIERS = ['lecteur', 'intime', 'collector'] as const;
export type Tier = (typeof TIERS)[number];

export const TIER_AMOUNTS: Record<Tier, string> = {
    lecteur: '9.00',
    intime: '19.00',
    collector: '39.00',
};

export interface Member {
    id: string;
    email: string;
}

export interface Product {
    name: string;
}

export interface SubscriptionResult {
    checkoutUrl: string;
    sessionId?: string;
    paymentId?: string;
}

export interface PaymentResult {
    checkoutUrl: string;
    paymentId: string;
}

export interface SubscriptionStatus {
    id: string;
    status: string;
    tier: string | null;
    currentPeriodEnd: Date | null;
}

export abstract class PaymentProviderBase {
    abstract createSubscription(tier: string, member: Member): Promise<SubscriptionResult>;
    abstract cancelSubscription(subscriptionId: string): Promise<unknown>;
    abstract createOneTimePayment(product: Product, amount: string | number, metadata: Record<string, string>): Promise<PaymentResult>;
    abstract verifyWebhook(req: Request): unknown | Promise<unknown>;
    abstract getSubscriptionStatus(id: string): Promise<SubscriptionStatus>;
}
