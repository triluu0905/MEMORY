// Settlement rules (PRODUCT.md P31 to P34). Pure functions: the future `settleOrder` transaction calls these.
import type { CallbackOutcome, CallbackResult, OrderStatus, PaymentOrder } from './provider.js';

export type SettlementDecision =
  | { action: 'apply'; status: Extract<OrderStatus, CallbackOutcome> }
  | { action: 'ignore'; reason: 'already_settled' }
  | { action: 'reject'; reason: 'provider_mismatch' | 'reference_mismatch' | 'amount_mismatch' };

// An order changes status once, from `pending`. Every later callback is a duplicate.
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return from === 'pending' && to !== 'pending';
}

export function decideSettlement(order: PaymentOrder, result: CallbackResult): SettlementDecision {
  if (order.provider !== result.provider) return { action: 'reject', reason: 'provider_mismatch' };
  if (order.providerRef === null || order.providerRef !== result.providerRef) return { action: 'reject', reason: 'reference_mismatch' };
  if (result.outcome === 'paid' && (!Number.isSafeInteger(result.amount) || result.amount !== order.amount)) return { action: 'reject', reason: 'amount_mismatch' };
  if (!canTransition(order.status, result.outcome)) return { action: 'ignore', reason: 'already_settled' };
  return { action: 'apply', status: result.outcome };
}

// Renewing early extends the current expiry. Paying after expiry starts from now.
export function planExpiryAfterPayment(current: Date | null, now: Date, days: number): Date {
  if (!Number.isInteger(days) || days <= 0) throw new RangeError('Plan duration must be a positive whole number of days');
  const base = current !== null && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * 86_400_000);
}
