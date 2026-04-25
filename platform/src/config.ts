export interface Config {
    ads: { enabled: boolean };
    payment: { provider: 'stripe' | 'mollie' };
    chatbot: { quotas: Record<string, number> };
    downloads: { urlTtl: number };
    audio: { urlTtl: number };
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
    }
};

export default config;
