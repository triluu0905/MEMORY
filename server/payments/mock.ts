// Mock payment provider (PRODUCT.md P30). It exists only outside production.
import { InvalidCallbackError, type CallbackInput, type CallbackResult, type PaymentOrder, type PaymentProvider } from './provider.js';

type Env = Record<string, string | undefined>;

export function mockPaymentEnabled(env: Env = process.env): boolean {
  return env.PAYMENT_MOCK === 'true' && env.NODE_ENV !== 'production';
}

// Call at server start. A production process with the mock switched on must not boot.
export function assertMockPaymentAllowed(env: Env = process.env): void {
  if (env.PAYMENT_MOCK === 'true' && env.NODE_ENV === 'production') {
    throw new Error('PAYMENT_MOCK=true is not allowed when NODE_ENV=production');
  }
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;

  constructor(env: Env = process.env) {
    assertMockPaymentAllowed(env);
    if (!mockPaymentEnabled(env)) throw new Error('Mock payments are disabled. Set PAYMENT_MOCK=true outside production.');
  }

  async createPayment(order: PaymentOrder): Promise<{ providerRef: string; redirectUrl: string }> {
    return { providerRef: order.id, redirectUrl: `/api/payments/mock/${encodeURIComponent(order.id)}` };
  }

  async verifyCallback(input: CallbackInput): Promise<CallbackResult> {
    const { orderId, result, amount } = input.body;
    if (typeof orderId !== 'string' || !orderId) throw new InvalidCallbackError('orderId is required');
    if (result !== 'success' && result !== 'failure') throw new InvalidCallbackError('result must be success or failure');
    if (typeof amount !== 'number' || !Number.isSafeInteger(amount)) throw new InvalidCallbackError('amount must be a whole number');
    return { provider: 'mock', providerRef: orderId, outcome: result === 'success' ? 'paid' : 'failed', amount };
  }
}
