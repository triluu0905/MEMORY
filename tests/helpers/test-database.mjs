import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';

// Every suite that writes to PostgreSQL gets its address here. Comparing two address strings is not
// enough: DATABASE_URL is normally unset while testing, and one database can be written several ways.

const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Host, port and database exactly as `pg` would connect. */
function target(url) {
  const { host, port, database } = new pg.Client({ connectionString: url });
  return { place: `${LOCAL.has(host) ? 'local' : host}:${port}/${database}`, database };
}

export function appDatabaseUrls() {
  const file = new URL('../../.env', import.meta.url);
  const saved = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')).DATABASE_URL : undefined;
  return [process.env.DATABASE_URL, saved].filter(Boolean);
}

/** Returns the address when it is clearly a disposable database, otherwise throws before any connection. */
export function checkTestDatabaseUrl(url, appUrls) {
  if (!url) throw new Error('Set TEST_DATABASE_URL to a separate disposable PostgreSQL database');
  const { place, database } = target(url);
  if (!/(^|[_-])test($|[_-])/.test(database ?? ''))
    throw new Error(`Refusing to test on "${database}": the database name must contain the word "test", such as memory_test`);
  if (appUrls.some((appUrl) => target(appUrl).place === place))
    throw new Error(`Refusing to test on ${place}: the app uses this database`);
  return url;
}

export const testDatabaseUrl = () => checkTestDatabaseUrl(process.env.TEST_DATABASE_URL, appDatabaseUrls());
