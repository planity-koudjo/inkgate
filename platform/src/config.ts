export interface Config {
    ads: { enabled: boolean };
    payment: { provider: 'stripe' | 'mollie' };
    chatbot: { quotas: Record<string, number> };
    downloads: { urlTtl: number };
    audio: { urlTtl: number };
    features: {
        subscriptions: boolean;
        purchases: boolean;
        downloads: boolean;
        affiliates: boolean;
    };
}

const config: Config = {
    ads: {
        enabled: false
    },
    payment: {
        provider: 'stripe'
    },
    chatbot: {
        quotas: {
            free: 3,       // lifetime
            lecteur: 0,    // no access
            intime: -1,    // unlimited
            collector: -1  // unlimited
        }
    },
    downloads: {
        urlTtl: 86400
    },
    audio: {
        urlTtl: 7200
    },
    features: {
        subscriptions: process.env.SUBSCRIPTIONS_ENABLED === 'true',
        purchases: process.env.PURCHASES_ENABLED === 'true',
        downloads: process.env.DOWNLOADS_ENABLED === 'true',
        affiliates: process.env.AFFILIATES_ENABLED === 'true',
    },
};

export default config;
