import { buildShipmentEmail, buildOrderFailedAlertEmail, buildSubscriptionCancelledEmail, buildPaymentFailedEmail } from '../emails';

describe('buildShipmentEmail', () => {
    it('no tracking — omits tracking line', () => {
        const html = buildShipmentEmail({});
        expect(html).not.toContain('suivi');
    });

    it('tracking number without url — shows number, no link', () => {
        const html = buildShipmentEmail({ trackingNumber: 'TRACK123' });
        expect(html).toContain('TRACK123');
        expect(html).not.toContain('<a href');
    });

    it('tracking number + https url — renders link', () => {
        const html = buildShipmentEmail({ trackingNumber: 'TRACK123', trackingUrl: 'https://track.example.com/TRACK123' });
        expect(html).toContain('<a href="https://track.example.com/TRACK123">TRACK123</a>');
    });

    it('http url rejected — no link rendered', () => {
        const html = buildShipmentEmail({ trackingNumber: 'TRACK123', trackingUrl: 'http://track.example.com/TRACK123' });
        expect(html).toContain('TRACK123');
        expect(html).not.toContain('<a href');
    });

    it('javascript: url rejected — no link rendered', () => {
        const html = buildShipmentEmail({ trackingNumber: 'T1', trackingUrl: 'javascript:alert(1)' });
        expect(html).not.toContain('<a href');
    });

    it('carrier included when provided', () => {
        const html = buildShipmentEmail({ trackingNumber: 'T1', carrier: 'DPD' });
        expect(html).toContain('(DPD)');
    });

    it('XSS in trackingNumber escaped', () => {
        const html = buildShipmentEmail({ trackingNumber: '<script>alert(1)</script>' });
        expect(html).not.toContain('<script>');
        expect(html).toContain('&lt;script&gt;');
    });

    it('XSS in carrier escaped', () => {
        const html = buildShipmentEmail({ trackingNumber: 'T1', carrier: '"><img src=x onerror=alert(1)>' });
        expect(html).not.toContain('<img');
        expect(html).toContain('&lt;img');
    });

    it('XSS in trackingUrl attribute escaped', () => {
        const html = buildShipmentEmail({ trackingNumber: 'T1', trackingUrl: 'https://x.com" onclick="alert(1)' });
        expect(html).not.toContain('" onclick="');
        expect(html).toContain('&quot;');
    });
});

describe('buildOrderFailedAlertEmail', () => {
    it('renders provider, externalId and orderId', () => {
        const html = buildOrderFailedAlertEmail({ provider: 'Printful', externalId: 'INKGATE-pay_123', orderId: 42 });
        expect(html).toContain('Printful');
        expect(html).toContain('INKGATE-pay_123');
        expect(html).toContain('42');
    });

    it('provider name appears in title and heading', () => {
        const html = buildOrderFailedAlertEmail({ provider: 'Bookvault', externalId: 'DOC-001', orderId: 1001 });
        expect(html).toContain('<title>Commande Bookvault');
        expect(html).toContain('<h1');
        expect(html).toContain('Bookvault');
    });

    it('XSS in provider escaped', () => {
        const html = buildOrderFailedAlertEmail({ provider: '<script>alert(1)</script>', externalId: 'id', orderId: 1 });
        expect(html).not.toContain('<script>');
        expect(html).toContain('&lt;script&gt;');
    });

    it('XSS in externalId escaped', () => {
        const html = buildOrderFailedAlertEmail({ provider: 'P', externalId: '<script>alert(1)</script>', orderId: 1 });
        expect(html).not.toContain('<script>');
        expect(html).toContain('&lt;script&gt;');
    });

    it('XSS in orderId escaped', () => {
        const html = buildOrderFailedAlertEmail({ provider: 'P', externalId: 'id', orderId: '"><img src=x>' });
        expect(html).not.toContain('<img');
        expect(html).toContain('&lt;img');
    });
});

describe('buildSubscriptionCancelledEmail', () => {
    beforeEach(() => { process.env.SITE_URL = 'https://inkgate.fr'; });
    afterEach(() => { delete process.env.SITE_URL; });

    it('contient mention résiliation et lien tarifs', () => {
        const html = buildSubscriptionCancelledEmail();
        expect(html).toContain('résilié');
        expect(html).toContain('https://inkgate.fr/#tarifs');
    });

    it('retourne du HTML valide (doctype + body)', () => {
        const html = buildSubscriptionCancelledEmail();
        expect(html).toContain('<!DOCTYPE html>');
        expect(html).toContain('</body>');
    });
});

describe('buildPaymentFailedEmail', () => {
    beforeEach(() => { process.env.SITE_URL = 'https://inkgate.fr'; });
    afterEach(() => { delete process.env.SITE_URL; });

    it('contient mention échec paiement et lien mise à jour', () => {
        const html = buildPaymentFailedEmail();
        expect(html).toContain('échoué');
        expect(html).toContain('https://inkgate.fr/mon-compte');
    });

    it('retourne du HTML valide (doctype + body)', () => {
        const html = buildPaymentFailedEmail();
        expect(html).toContain('<!DOCTYPE html>');
        expect(html).toContain('</body>');
    });
});
