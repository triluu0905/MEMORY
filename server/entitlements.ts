// Plan and feature gating (PRODUCT.md P36 to P40). Pure functions: no I/O, not yet wired into server.ts.
// The lists of core and paid features are not decided yet, so the default paid list is empty.
export interface PlanState { planCode: string | null; planExpiresAt: Date | null }
export type PlanWarning = 'none' | 'expiring' | 'expired';

export const PAID_FEATURES: readonly string[] = [];
export const EXPIRY_WARNING_DAYS = 7;

export function isPlanActive(state: PlanState, now: Date = new Date()): boolean {
  return state.planExpiresAt !== null && state.planExpiresAt.getTime() > now.getTime();
}

// A feature that is not in `paid` is a core feature and is always enabled.
export function isFeatureEnabled(feature: string, state: PlanState, paid: readonly string[] = PAID_FEATURES, now: Date = new Date()): boolean {
  return !paid.includes(feature) || isPlanActive(state, now);
}

export function featureMap(state: PlanState, paid: readonly string[] = PAID_FEATURES, now: Date = new Date()): Record<string, boolean> {
  const active = isPlanActive(state, now);
  return Object.fromEntries(paid.map(feature => [feature, active]));
}

export function planWarning(state: PlanState, now: Date = new Date(), days: number = EXPIRY_WARNING_DAYS): PlanWarning {
  if (state.planExpiresAt === null) return 'none';
  const remaining = state.planExpiresAt.getTime() - now.getTime();
  if (remaining <= 0) return 'expired';
  return remaining <= days * 86_400_000 ? 'expiring' : 'none';
}
