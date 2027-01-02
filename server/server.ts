// Composition root: builds the dependencies once, routes requests, serves static files.
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { stat, readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, extname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import pg from 'pg';
import { AccessPolicy } from './access.js';
import { handleAdmin } from './admin.js';
import { handleBusiness } from './business.js';
import { appOrigin, assertConfig, isProduction, trustProxy } from './config.js';
import { DiskFileStore } from './file-store.js';
import { baseHeaders } from './http-headers.js';
import { cookies, jsonBody, send, type HttpError } from './http.js';
import { checkMailer, createMailer } from './mailer.js';
import { kickMail, startJobs } from './outbox.js';
import { AUTH_LIMITS, RateLimiter } from './rate-limit.js';
import { createRepositories } from './repositories/index.js';
import { accountRoutes } from './routes/account.js';
import { verificationRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/auth.js';
import { chemicalRoutes } from './routes/chemicals.js';
import { labCatalogRoutes } from './routes/lab-catalog.js';
import { fileRoutes } from './routes/files.js';
import { memberRoutes } from './routes/members.js';
import { match, type AccountCtx, type Deps, type Route } from './routes/route.js';
import { projectAccessRoutes } from './routes/project-access.js';
import { workspaceRoutes } from './routes/workspace.js';
import { hash } from './security.js';
import { canonicalPath, pageForPath } from './slug.js';
import { isIndexable, robotsTxt, sitemapXml, withOrigin } from './seo.js';
import { rowsState, runSplit } from './split-projects.js';
import { backfillWorkspaceSlugs } from './workspace-slug.js';
import { seedSharedChemicals } from './chemical-seed.js';

const root = resolve(import.meta.dirname, '../..');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
assertConfig();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// An idle connection that breaks (database restart, network drop) is reported here. Without a listener Node stops the whole server; the pool replaces the connection on its own.
pool.on('error', error => console.error('Idle database connection failed:', error.message));
const mailer = createMailer();
const files = new DiskFileStore(resolve(root, process.env.UPLOAD_DIR || 'uploads'));
const repos = createRepositories(pool);
const deps: Deps = { repos, access: new AccessPolicy(repos.workspaces), mailer, files, limiter: new RateLimiter(AUTH_LIMITS, 15 * 60_000, trustProxy), appOrigin, isProduction, kickMail: () => kickMail(pool, mailer) };
const accountTable: Route<AccountCtx>[] = [...accountRoutes, ...verificationRoutes, ...workspaceRoutes, ...projectAccessRoutes, ...memberRoutes, ...chemicalRoutes, ...labCatalogRoutes, ...fileRoutes];
const mime: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };

/** Browser pages get the error page; the status travels in a meta tag so the page can show the right message. */
async function errorPage(res: ServerResponse, status: number): Promise<void> {
  try {
    const html = (await readFile(resolve(root, 'dist', 'error.html'), 'utf8')).replace('<meta name="robots"', `<meta name="status" content="${status}">\n<meta name="robots"`);
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' });
    res.end(html);
  } catch { send(res, status, { error: status === 404 ? 'Not found' : 'Server error' }); }
}

function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  let matches = true;
  try { if (origin) matches = new URL(origin).host === req.headers.host; }
  catch { matches = false; }
  return matches && req.headers['sec-fetch-site'] !== 'cross-site';
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const method = req.method || 'GET';
  if (!['GET', 'HEAD'].includes(method) && !originAllowed(req)) return send(res, 403, { error: 'Origin rejected' });
  if (url.pathname === '/api/health' && method === 'GET') { await pool.query('SELECT 1'); return send(res, 200, { ok: true }); }
  const open = match(publicRoutes, method, url.pathname);
  if (open) return open.route.handler({ req, res, url, deps }, open.m);
  const token = cookies(req).memory_session;
  const account = token ? await repos.users.bySession(hash(token)) : null;
  if (!account) return send(res, 401, { error: 'Sign in required' });
  await repos.workspaces.ensurePersonal(account.id);
  const handlerContext = { orgs: repos.orgs, admin: repos.admin, chemicals: repos.chemicals, labCatalog: repos.labCatalog, account, req, res, url, method, send, jsonBody, appOrigin, files };
  if (await handleBusiness(handlerContext)) return;
  if (await handleAdmin(handlerContext)) return;
  const hit = match(accountTable, method, url.pathname);
  if (hit) return hit.route.handler({ req, res, url, deps, account }, hit.m);
  send(res, 404, { error: 'Not found' });
}

function textFile(res: ServerResponse, type: string, body: string): void {
  res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'content-length': Buffer.byteLength(body), 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=3600' });
  res.end(body);
}

async function staticFile(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (url.pathname === '/robots.txt') return textFile(res, 'text/plain', robotsTxt(appOrigin));
  if (url.pathname === '/sitemap.xml') return textFile(res, 'application/xml', sitemapXml(appOrigin));
  const moved = canonicalPath(url.pathname);
  if (moved) {
    res.writeHead(301, { location: moved + url.search, 'cache-control': 'no-store' });
    return void res.end();
  }
  let name = url.pathname === '/' ? '/index.html' : url.pathname;
  // /<biz> opens the business page, /<biz>/<workspace> and /me the app, /me/members the members page. The API decides if it exists.
  name = pageForPath(name) ?? name;
  const path = resolve(root, 'dist', '.' + name);
  if (!path.startsWith(resolve(root, 'dist') + '/')) return errorPage(res, 404);
  try {
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Not a file');
    // Only the landing page and sign-up are for search results; every other page is private or a tool screen.
    const robots: Record<string, string> = extname(path) === '.html' && !isIndexable(url.pathname) ? { 'x-robots-tag': 'noindex, nofollow' } : {};
    if (name === '/index.html') {
      const html = withOrigin(await readFile(path, 'utf8'), appOrigin);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(html), 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'cache-control': 'no-store', ...robots });
      res.end(html);
      return;
    }
    res.writeHead(200, { ...robots, 'content-type': mime[extname(path)] || 'application/octet-stream', 'content-length': info.size, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'cache-control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store' });
    await pipeline(createReadStream(path), res).catch(error => console.error('Static file stream failed:', (error as Error).message));
  } catch { await errorPage(res, 404); }
}

/** Bring the database up to the schema this code expects, then refuse to start if a required column is still missing.
 *  schema.sql is written to be re-run safely (IF NOT EXISTS). Skipped with SKIP_SCHEMA=1. */
async function prepareDatabase(): Promise<void> {
  // Checked before anything is written: this server cannot read documents that still hold their projects (specs/project-rows/TECH.md).
  const rows = await rowsState(pool);
  if (rows === 'whole' || (rows === 'empty' && process.env.SKIP_SCHEMA === '1'))
    throw new Error('projects are not stored as rows yet. Back up the database, then run: npm run split:projects -- --run');
  if (process.env.SKIP_SCHEMA !== '1') await pool.query(await readFile(resolve(root, 'server/schema.sql'), 'utf8'));
  if (rows === 'empty') await runSplit(pool, true);
  if (process.env.SKIP_SCHEMA !== '1') await backfillWorkspaceSlugs(pool);
  if (process.env.SKIP_SCHEMA !== '1') await seedSharedChemicals(pool, resolve(root, 'server/data/chemicals-shared.json'));
  const need: Record<string, string[]> = { users: ['id', 'email', 'username'], workspace_registry: ['slug'] };
  for (const [table, columns] of Object.entries(need)) {
    const { rows } = await pool.query('SELECT column_name FROM information_schema.columns WHERE table_name = $1', [table]);
    const have = new Set(rows.map(r => r.column_name));
    const missing = columns.filter(c => !have.has(c));
    if (missing.length) throw new Error(`Database is behind the code: table ${table} lacks ${missing.join(', ')}. Run server/schema.sql.`);
  }
}
try { await prepareDatabase(); } catch (e) { console.error('Startup stopped:', (e as Error).message); process.exit(1); }

const server = http.createServer(async (req, res) => {
  try {
    for (const [name, value] of Object.entries(baseHeaders)) res.setHeader(name, value);
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else await staticFile(req, res, url);
  } catch (error) {
    console.error(error);
    const failure = error as HttpError;
    if ((req.url || '').startsWith('/api/')) send(res, failure.status || 500, { error: failure.status ? failure.message : 'Server error' });
    else await errorPage(res, failure.status || 500);
  }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
startJobs(pool, mailer);
void checkMailer(mailer);
