import type { IncomingMessage } from 'node:http';

export type RateRule = { /** Most requests from one address in the window. */ ip: number; /** Most requests from one address about one subject (an account name, an email) in the window. */ subject?: number };

/** One rule per kind of request, so a busy login page cannot use up the sign-up or password reset budget. */
export const AUTH_LIMITS = {
  register: { ip: 10 },
  login: { ip: 40, subject: 8 },
  forgot: { ip: 10, subject: 5 },
  reset: { ip: 20 },
  verify: { ip: 30 },
  resend: { ip: 30, subject: 6 },
  password: { ip: 40, subject: 8 }
} as const satisfies Record<string, RateRule>;
export type RateScope = keyof typeof AUTH_LIMITS;

/** Counts attempts per client in a fixed window. Expired entries are removed on a timer. */
export class RateLimiter {
  private readonly entries = new Map<string, { count: number; reset: number }>();
  constructor(private readonly rules: Record<string, RateRule>, private readonly windowMs: number, private readonly trustProxy: boolean, private readonly now: () => number = Date.now) {
    setInterval(() => this.prune(), 5 * 60_000).unref();
  }

  /** The client address. Behind a trusted proxy it is the last X-Forwarded-For entry, the one the proxy itself added. */
  clientKey(req: IncomingMessage): string {
    const forwarded = this.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop()?.trim() : '';
    return forwarded || req.socket.remoteAddress || 'unknown';
  }

  /** True when this request is over a limit. `subject` narrows the count to one account name or email from the same address. */
  limited(req: IncomingMessage, scope: RateScope, subject?: string): boolean {
    const rule = this.rules[scope]!;
    const ip = this.clientKey(req);
    const overIp = this.hit(`${scope}|${ip}`) > rule.ip;
    // Both counters always run, so one over-limit check never hides the other's count.
    const overSubject = subject && rule.subject ? this.hit(`${scope}|${ip}|${subject.slice(0, 120).toLowerCase()}`) > rule.subject : false;
    return overIp || overSubject;
  }

  private hit(key: string): number {
    const now = this.now();
    const entry = this.entries.get(key);
    if (!entry || entry.reset < now) { this.entries.set(key, { count: 1, reset: now + this.windowMs }); return 1; }
    entry.count += 1;
    return entry.count;
  }

  private prune(): void {
    const now = this.now();
    for (const [key, entry] of this.entries) if (entry.reset < now) this.entries.delete(key);
  }
}
