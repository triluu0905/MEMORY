import type { PaymentProvider, ProviderName } from './provider.js';
import { MockPaymentProvider } from './mock.js';

// VNPay and MoMo are added in the last slice, after reading each provider's official documentation.
export function getProvider(name: ProviderName, env: Record<string, string | undefined> = process.env): PaymentProvider {
  if (name === 'mock') return new MockPaymentProvider(env);
  throw new Error(`Payment provider "${name}" is not implemented yet`);
}
