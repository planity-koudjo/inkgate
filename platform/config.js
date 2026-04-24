module.exports = {
    ads: {
        enabled: false
    },
    payment: {
        provider: 'stripe' // 'stripe' | 'mollie'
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
        urlTtl: 86400  // seconds — signed ebook URLs
    },
    audio: {
        urlTtl: 7200   // seconds — signed MP3 URLs
    }
};
