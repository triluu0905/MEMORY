// Limits for invitation mail (D-28, E4 to E9). One place for every number so the owner can tune them.
export const INVITE_LIMITS = {
  perWorkspaceHour: 20,
  perWorkspaceDay: 50,
  perInviterHour: 20,
  perRecipientDay: 3,
  resendMinSeconds: 10 * 60,
  resendMax: 3,
  openPerWorkspace: 100,
  messageMax: 500
} as const;

/** Password reset mail per account. Counted from the outbox, so it holds across restarts and across servers. */
export const RESET_LIMITS = { perHour: 3 } as const;

const HOUR = 3600, DAY = 86400;
export type MailUsage = { workspace: number[]; inviter: number[]; recipient: number[] };
export type LimitResult = { reason: 'workspace_hour' | 'workspace_day' | 'inviter_hour' | 'recipient_day'; retryAfterSeconds: number } | null;

/** Wait time until the oldest mail inside the window leaves it, so that one more mail fits. */
function wait(times: number[], now: number, max: number, windowSeconds: number): number | null {
  const inside = times.filter(t => now - t < windowSeconds * 1000).sort((a, b) => a - b);
  if (inside.length < max) return null;
  return Math.max(1, Math.ceil((inside[inside.length - max]! + windowSeconds * 1000 - now) / 1000));
}

/** Pure check. `now` and every time are milliseconds since the epoch. Returns the first limit that is full. */
export function checkMailLimits(now: number, usage: MailUsage): LimitResult {
  const checks: Array<[NonNullable<LimitResult>['reason'], number | null]> = [
    ['workspace_hour', wait(usage.workspace, now, INVITE_LIMITS.perWorkspaceHour, HOUR)],
    ['workspace_day', wait(usage.workspace, now, INVITE_LIMITS.perWorkspaceDay, DAY)],
    ['inviter_hour', wait(usage.inviter, now, INVITE_LIMITS.perInviterHour, HOUR)],
    ['recipient_day', wait(usage.recipient, now, INVITE_LIMITS.perRecipientDay, DAY)]
  ];
  for (const [reason, seconds] of checks) if (seconds !== null) return { reason, retryAfterSeconds: seconds };
  return null;
}

/** Resend rule: at least `resendMinSeconds` after the last mail, at most `resendMax` resends. */
export function checkResend(now: number, lastMailAt: number | null, resendCount: number): { reason: 'resend_wait' | 'resend_max'; retryAfterSeconds: number } | null {
  if (resendCount >= INVITE_LIMITS.resendMax) return { reason: 'resend_max', retryAfterSeconds: 0 };
  if (lastMailAt !== null && now - lastMailAt < INVITE_LIMITS.resendMinSeconds * 1000) return { reason: 'resend_wait', retryAfterSeconds: Math.ceil((lastMailAt + INVITE_LIMITS.resendMinSeconds * 1000 - now) / 1000) };
  return null;
}

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}
