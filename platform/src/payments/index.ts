import config from '../config';
import { StripeProvider } from './providers/stripe';
import { MollieProvider } from './providers/mollie';
import type { PaymentProviderBase } from './base';

let _provider: PaymentProviderBase | null = null;

export function getProvider(): PaymentProviderBase {
    if (_provider) return _provider;

    const { provider } = config.payment;

    if (provider === 'stripe') {
        _provider = new StripeProvider();
    } else {
        _provider = new MollieProvider();
    }

    return _provider;
}

// Used in tests to reset between provider switches
export function resetProvider(): void {
    _provider = null;
}
