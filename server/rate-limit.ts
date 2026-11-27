import type { IncomingMessage } from 'node:http';

/** Counts attempts per client in a fixed window. Expired entries are removed on a timer. */
export class RateLimiter {
  private readonly entries = new Map<string, { count: number; reset: number }>();
  constructor(private readonly max: number, private readonly windowMs: number, private readonly trustProxy: boolean) {
    setInterval(() => this.prune(), 5 * 60_000).unref();
  }
  /** True when this request is over the limit. */
  limited(req: IncomingMessage): boolean {
    const forwarded = this.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop()?.trim() : '';
    const key = forwarded || req.socket.remoteAddress || 'unknown', now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || entry.reset < now) { this.entries.set(key, { count: 1, reset: now + this.windowMs }); return false; }
    entry.count += 1;
    return entry.count > this.max;
  }
  private prune(): void {
    const now = Date.now();
    for (const [key, entry] of this.entries) if (entry.reset < now) this.entries.delete(key);
  }
}
