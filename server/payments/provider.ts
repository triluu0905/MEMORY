// Payment provider contract (TECH.md, "Thanh toán"). Types only.
export type ProviderName = 'mock' | 'vnpay' | 'momo';
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled';
export type CallbackOutcome = 'paid' | 'failed' | 'cancelled';

export interface PaymentOrder {
  id: string;
  provider: ProviderName;
  providerRef: string | null;
  status: OrderStatus;
  amount: number;
  currency: string;
}

// Raw request data handed to a provider. A real provider verifies the signature from this data.
export interface CallbackInput {
  query: Record<string, string>;
  body: Record<string, unknown>;
  headers: Record<string, string | undefined>;
}

export interface CallbackResult {
  provider: ProviderName;
  providerRef: string;
  outcome: CallbackOutcome;
  amount: number;
}

export class InvalidCallbackError extends Error {}

export interface PaymentProvider {
  readonly name: ProviderName;
  createPayment(order: PaymentOrder): Promise<{ providerRef: string; redirectUrl: string }>;
  // Must throw InvalidCallbackError when the callback is malformed or its signature is wrong.
  verifyCallback(input: CallbackInput): Promise<CallbackResult>;
}
