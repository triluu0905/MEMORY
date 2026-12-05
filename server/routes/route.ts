import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AccessPolicy } from '../access.js';
import type { FileStore } from '../file-store.js';
import type { Account } from '../http.js';
import type { Mailer } from '../mailer.js';
import type { RateLimiter } from '../rate-limit.js';
import type { Repositories } from '../repositories/index.js';

/** Everything a handler may use. Handlers never build their own dependencies. */
export type Deps = { repos: Repositories; access: AccessPolicy; mailer: Mailer; files: FileStore; limiter: RateLimiter; appOrigin: string; isProduction: boolean; kickMail: () => void };
export type PublicCtx = { req: IncomingMessage; res: ServerResponse; url: URL; deps: Deps };
export type AccountCtx = PublicCtx & { account: Account };
export type Route<C> = { method: string; pattern: RegExp; handler: (c: C, m: RegExpMatchArray) => Promise<void> };

export const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const route = <C>(method: string, path: string, handler: Route<C>['handler']): Route<C> => ({ method, pattern: new RegExp(`^${path}$`, 'i'), handler });

export function match<C>(table: Route<C>[], method: string, pathname: string): { route: Route<C>; m: RegExpMatchArray } | null {
  for (const r of table) { if (r.method !== method) continue; const m = pathname.match(r.pattern); if (m) return { route: r, m }; }
  return null;
}
