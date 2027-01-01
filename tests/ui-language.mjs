/* English screen check (Memory UI Checks M6). Opens the app in English and lists every Vietnamese text left on a screen.
 *   npm run check:language               all screens
 *   npm run check:language -- --only chart    only screens whose name contains "chart"
 *   npm run check:language -- --verbose  also print what was pressed and page errors
 * It needs no running app and never touches your data: it starts its own server on a free port with the disposable
 * database of scripts/test-pg14.sh. It presses every button it can see on each screen, then every new button in the
 * menu or dialog that opened, so a button added later is checked without editing this file.
 * Needs playwright-cli (npm i -g @playwright/cli) and Google Chrome. No screenshots and no AI. */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { DONE, MAIN, languageProjects } from './helpers/language-data.mjs';
import { appDatabaseUrls, checkTestDatabaseUrl } from './helpers/test-database.mjs';
import { VIETNAMESE_PATTERNS } from './helpers/vietnamese.mjs';

const root = new URL('../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const verbose = argv.includes('--verbose');
const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : '';
const WORKERS = Math.min(8, Math.max(2, availableParallelism() - 2)); // the server allows 10 sign-ups

// Texts that are meant to stay Vietnamese on an English screen, with the reason.
const EXCEPT = new Map([
  ['Tiếng Việt', 'the name of the language, in that language'],
  ['← Trang chủ / Home', 'a link in both languages'],
]);

const { chromium } = (() => {
  try {
    const cli = realpathSync(execFileSync('which', ['playwright-cli'], { encoding: 'utf8' }).trim());
    return createRequire(cli)('playwright-core');
  } catch {
    console.error('playwright-cli is missing. Install it once: npm i -g @playwright/cli');
    process.exit(2);
  }
})();

const started = execFileSync('bash', [join(root, 'scripts/test-pg14.sh'), 'start'], {
  encoding: 'utf8',
});
const serverUrl = checkTestDatabaseUrl(started.match(/TEST_DATABASE_URL=(\S+)/)[1], appDatabaseUrls());

const freePort = () =>
  new Promise((resolve) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
// Its own build in a temporary folder: a build in the project folder during the run would swap the files being tested.
const built = mkdtempSync(join(tmpdir(), 'memory-language-'));
const bin = (name) => join(root, 'node_modules/.bin', name);
try {
  execFileSync(bin('vite'), ['build', '--outDir', join(built, 'dist'), '--emptyOutDir', '--logLevel', 'error'], {
    cwd: root,
    stdio: 'inherit',
  });
  execFileSync(bin('tsc'), ['-p', 'tsconfig.server.json', '--outDir', join(built, 'dist-server')], {
    cwd: root,
    stdio: 'inherit',
  });
} catch {
  rmSync(built, { recursive: true, force: true });
  console.error('The app does not build; see the message above.');
  process.exit(2);
}
cpSync(join(root, 'server'), join(built, 'server'), { recursive: true });
cpSync(join(root, 'package.json'), join(built, 'package.json'));
symlinkSync(join(root, 'node_modules'), join(built, 'node_modules'));
const stamp = Date.now().toString(36);
// Its own database: the admin screen lists every business, and other suites leave Vietnamese names in memory_test.
const database = `memory_test_language_${stamp}`;
const databaseUrl = serverUrl.replace(/[^/]+$/, database);
const admin = new pg.Client({ connectionString: serverUrl });
await admin.connect();
// A run stopped with Ctrl+C leaves its database behind; nothing is connected to it any more.
const { rows: left } = await admin.query(
  `SELECT datname FROM pg_database d WHERE datname LIKE 'memory\\_test\\_language\\_%' AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)`,
);
for (const { datname } of left) await admin.query(`DROP DATABASE IF EXISTS "${datname}"`);
await admin.query(`CREATE DATABASE ${database}`);
const pool = new pg.Pool({ connectionString: databaseUrl });
const leaks = new Map();
const problems = [];
const pageErrors = new Set();
const pressed = new Map();
const skipped = [];
let server, browser;

const call = async (path, method = 'GET', body, cookie) => {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', origin: base, ...(cookie ? { cookie } : {}) },
    body: body && JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json().catch(() => null),
    cookie: r.headers.get('set-cookie')?.split(';')[0],
  };
};
const must = (what, r) => {
  if (r.status >= 300) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.data)}`);
  return r;
};

/** One throwaway person per worker, so what one worker presses cannot change another worker's screen. */
async function person(n) {
  const name = `lang-${n}-${stamp}`;
  const reg = must(
    'sign-up',
    await call('/api/register', 'POST', {
      name,
      username: name,
      email: `${name}@example.test`,
      password: `pw-${stamp}-${Math.random().toString(36).slice(2)}`,
    }),
  );
  const user = { id: reg.data.user.id, cookie: reg.cookie, slug: `lang-${n}-${stamp}` };
  await pool.query('UPDATE users SET email_verified_at=now(), is_system_admin=true, language=$2 WHERE id=$1', [
    user.id,
    'en',
  ]);
  must('business', await call('/api/orgs', 'POST', { name: 'Test Lab', slug: user.slug }, user.cookie));
  user.lab = (await call(`/api/orgs/${user.slug}`, 'GET', undefined, user.cookie)).data.workspaces[0].slug;
  const ws = await call('/api/workspace', 'GET', undefined, user.cookie);
  user.data = { charts: [], ...ws.data?.data, projects: languageProjects() };
  if (user.data.user) user.data.user.language = 'en';
  await restore(user);
  return user;
}
async function restore(user) {
  const now = await call('/api/workspace', 'GET', undefined, user.cookie);
  must(
    'loading the test data',
    await call(
      '/api/workspace',
      'PUT',
      { data: user.data, revision: now.data.revision, baseHashes: now.data.hashes },
      user.cookie,
    ),
  );
}

/** Screens by name. `path` gets the worker's user. Public pages run signed out. */
function screens(calcIds) {
  const mine = (name, path) => ({ name, path: () => `/me${path}` });
  const open = (file) => ({ name: file, path: () => `/${file}.html`, signedOut: true });
  return [
    ...['overview', 'experiments', 'process', 'output'].map((tab) =>
      mine(`project ${tab}`, `/projects/${MAIN}/${tab}`),
    ),
    ...['overview', 'experiments', 'process', 'output'].map((tab) =>
      mine(`empty project ${tab}`, `/projects/langempty/${tab}`),
    ),
    mine('archived project', `/projects/${DONE}/experiments`),
    mine('home', ''),
    mine('export', '/export'),
    mine('archive', '/archive'),
    mine('trash', '/trash'),
    mine('workspace', '/workspace'),
    mine('chart list', '/chart'),
    { name: 'chart open', path: (u) => `/me/chart/${u.data.charts[0].id}` },
    ...calcIds.map((id) => mine(`calc ${id}`, `/calc/${id}`)),
    mine('members', '/members'),
    mine('settings', '/settings'),
    { name: 'business', path: (u) => `/${u.slug}` },
    { name: 'business workspace', path: (u) => `/${u.slug}/${u.lab}` },
    { name: 'business workspace members', path: (u) => `/${u.slug}/${u.lab}/members` },
    { name: 'create business', path: () => '/create-business.html' },
    { name: 'admin', path: () => '/admin.html' },
    ...['index', 'login', 'signup', 'forgot-password', 'reset-password', 'verify-email', 'privacy', 'error'].map(open),
  ];
}

const settle = async (page, most = 2000) => {
  const end = Date.now() + most;
  await sleep(60);
  while (Date.now() < end && (await page.evaluate(() => window.__lang?.quiet() ?? 0).catch(() => 0)) < 90)
    await sleep(30);
};

async function newPage(user, signedOut) {
  const context = await browser.newContext({
    locale: 'en-GB',
    viewport: { width: 1280, height: 900 },
  });
  if (!signedOut) {
    const [name, value] = user.cookie.split('=');
    await context.addCookies([{ name, value, url: base }]);
  }
  await context.addInitScript(
    `if (location.protocol === 'http:') { localStorage.setItem('memory.lang','en'); ${signedOut ? '' : "localStorage.setItem('memory.cookie-notice','1');"} } window.__viPattern=${JSON.stringify(VIETNAMESE_PATTERNS.map((p) => [p.source, p.flags]))}`,
  );
  await context.addInitScript({ path: join(root, 'tests/helpers/page-text-scan.js') });
  // Nothing outside this computer: the web font of a slow network kept a page loading for more than 30 seconds.
  await context.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
  // Only the workspace document is really saved, because it can be put back. Other writes (sign out, invite, delete)
  // get a server error, which also shows the app's own failure text.
  await context.route('**/api/**', (route) => {
    const r = route.request();
    if (r.method() === 'GET' || new URL(r.url()).pathname === '/api/workspace') return route.continue();
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: '{"error":"Server error"}',
    });
  });
  const page = await context.newPage();
  page.dialog = '';
  page.on('dialog', (d) => {
    page.dialog = d.type() === 'beforeunload' ? '' : d.message();
    d.accept().catch(() => {});
  });
  page.on('pageerror', (e) =>
    pageErrors.add(`${new URL(page.url()).pathname}: ${(e.stack || e.message).split('\n').slice(0, 3).join(' ')}`),
  );
  context.on('page', (p) => {
    if (p !== page) p.close().catch(() => {});
  });
  return page;
}

/** Asks the page, once more if a press has just opened another page. */
async function ask(page, fn, arg) {
  try {
    return await page.evaluate(fn, arg);
  } catch (e) {
    if (!/context was destroyed|__lang/.test(e.message)) throw e;
    await page.waitForLoadState();
    await settle(page);
    return page.evaluate(fn, arg);
  }
}

async function collect(page, where) {
  const out = await ask(page, () => window.__lang.read());
  if (page.dialog) out.push([page.dialog, 'browser dialog']);
  page.dialog = '';
  for (const [text, place] of out) if (!EXCEPT.has(text) && !leaks.has(text)) leaks.set(text, `${where} (${place})`);
}

async function visit(page, user, screen) {
  const path = screen.path(user);
  // Start clean: a view choice from the last press must not carry over.
  if (page.url().startsWith(base))
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  await page.goto('about:blank');
  if (!screen.signedOut) await restore(user);
  const answer = await page.goto(base + path);
  if (!answer?.ok()) throw new Error(`${path} answered ${answer?.status()}`);
  await settle(page, 10_000);
}

/** A page can still be drawing under load, so wait a moment for the button. */
async function press(page, key, wait = 1500) {
  for (const end = Date.now() + wait; ; await sleep(50)) {
    if (await ask(page, (k) => window.__lang.press(k), key)) return true;
    if (Date.now() > end) return false;
  }
}

/** Buttons of the frame (menu, top bar) are the same everywhere: press them once for the whole run. */
const shellDone = new Set();
/** What a menu or dialog holds is pressed once per opener, whatever screen opened it. */
const innerDone = new Set();

/** Presses each button that the last press brought up, then what that one brings up: menu, dialog, confirm. */
const DEPTH = 3;
async function inner(page, user, screen, trail, known, where) {
  const opener = trail.at(-1).key.split('|')[0];
  const now = await ask(page, () => window.__lang.list());
  const next = now.filter((x) => !known.has(x.key) && !innerDone.has(`${opener} › ${x.key}`));
  // Claimed at once, so that another worker does not press the same ones.
  for (const x of next) innerDone.add(`${opener} › ${x.key}`);
  const seen = new Set([...known, ...now.map((x) => x.key)]);
  let count = 0;
  for (const [i, x] of next.entries()) {
    if (i) {
      await visit(page, user, screen);
      for (const step of trail) {
        await press(page, step.key);
        await settle(page);
      }
    }
    // Some new buttons only exist by chance of timing, such as Undo in a notice. A missing one is skipped, not a failure.
    if (!(await press(page, x.key, 300))) continue;
    count++;
    await settle(page);
    const here = `${where} › ${x.name}`;
    await collect(page, here);
    if (trail.length + 1 < DEPTH) count += await inner(page, user, screen, [...trail, x], seen, here);
  }
  return count;
}

async function crawl(page, user, screen) {
  await visit(page, user, screen);
  const state = await ask(page, () => ({
    lang: document.documentElement.lang,
    path: location.pathname,
    size: document.body.innerText.trim().length,
  }));
  const wanted = screen.path(user);
  if (state.lang !== 'en') problems.push(`${screen.name}: opened in "${state.lang}", not English`);
  // A project address gains the project name after its id.
  if (state.path.replace(/(\/projects\/[^/-]+)[^/]*/, '$1') !== wanted)
    problems.push(`${screen.name}: asked for ${wanted}, landed on ${state.path}`);
  if (state.size < 40) problems.push(`${screen.name}: the page is almost empty`);
  await collect(page, screen.name);
  const first = (await ask(page, () => window.__lang.list())).filter(
    (b) => !b.shell || (!shellDone.has(b.key) && shellDone.add(b.key)),
  );
  const known = new Set((await ask(page, () => window.__lang.list())).map((b) => b.key));
  let count = 0,
    fresh = true;
  for (const b of first) {
    const where = `${screen.name} › ${b.name}`;
    if (!fresh) await visit(page, user, screen);
    fresh = false;
    if (!(await press(page, b.key))) {
      skipped.push(where);
      continue;
    }
    count++;
    await settle(page);
    await collect(page, where);
    count += await inner(page, user, screen, [b], known, where);
  }
  pressed.set(screen.name, count);
}

const t0 = Date.now();
// However the run ends, the server it started and its build go with it. The next run drops a database left behind.
process.on('exit', () => {
  server?.kill();
  rmSync(built, { recursive: true, force: true });
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit(130));
try {
  await pool.query(readFileSync(join(root, 'server/schema.sql'), 'utf8'));
  server = spawn(process.execPath, [join(built, 'dist-server/server/server.js')], {
    cwd: built,
    stdio: 'ignore',
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      UPLOAD_DIR: join(built, 'uploads'),
      PORT: String(port),
      HOST: '127.0.0.1',
      APP_ORIGIN: base,
      NODE_ENV: 'development',
      TABLE_LAYOUT: 'true',
      SMTP_HOST: '',
    },
  });
  for (let i = 0; ; i++) {
    if (server.exitCode !== null || i > 80) throw new Error('the test server did not start');
    if (
      await fetch(`${base}/api/health`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await sleep(100);
  }
  browser = await chromium.launch({ channel: 'chrome' });
  const people = [];
  for (let n = 0; n < WORKERS; n++) people.push(await person(n));

  // A chart is made by the app itself, so its data always has the current shape.
  let calcIds = [];
  await Promise.all(
    people.map(async (user, n) => {
      const page = await newPage(user);
      await page.goto(`${base}/me/chart`);
      await settle(page);
      // Both are awaited together: a wait left alone would end the run without its clean-up.
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/api/workspace'), {
          timeout: 10_000,
        }),
        page.locator('#view [data-act="newChart"]').first().click({ timeout: 10_000 }),
      ]);
      user.data = (await call('/api/workspace', 'GET', undefined, user.cookie)).data.data;
      if (!user.data.charts?.length) throw new Error('no chart was made; fix tests/ui-language.mjs');
      if (!n) {
        await page.goto(`${base}/me/calc`);
        await settle(page);
        calcIds = await page.evaluate(() =>
          [...document.querySelectorAll('.clist a.ci')].map((a) => a.pathname.split('/').pop()),
        );
        if (calcIds.length < 5) throw new Error(`only ${calcIds.length} calculators found; fix tests/ui-language.mjs`);
        // Self-test: the scan must see planted text of every kind, also a notice that is gone at once.
        await page.evaluate(() => {
          const d = document.createElement('div');
          d.innerHTML = '<p>chữ thử một</p><button title="chữ thử hai"></button><input placeholder="chữ thử ba">';
          document.body.append(d);
          setTimeout(() => d.remove(), 40);
        });
        await sleep(150);
        const seen = (await page.evaluate(() => window.__lang.read())).map(([x]) => x);
        for (const x of ['chữ thử một', 'chữ thử hai', 'chữ thử ba'])
          if (!seen.includes(x)) problems.push(`self-test: the scan missed "${x}"`);
      }
      await page.context().close();
    }),
  );

  // The longest first, so that no worker is left alone with one at the end.
  const long = [
    'chart list',
    'project process',
    'project experiments',
    'home',
    'archived project',
    'empty project experiments',
  ];
  const queue = screens(calcIds)
    .filter((s) => s.name.includes(only))
    .sort((a, b) => long.includes(b.name) - long.includes(a.name));
  if (!queue.length) throw new Error(`no screen name contains "${only}"`);
  await Promise.all(
    people.map(async (user) => {
      for (let s; (s = queue.shift()); ) {
        const page = await newPage(user, s.signedOut);
        const t = Date.now();
        try {
          await crawl(page, user, s);
        } catch (e) {
          problems.push(`${s.name}: ${String(e.message).split('\n')[0]}`);
        }
        if (verbose)
          console.log(`${s.name}: ${pressed.get(s.name) ?? '?'} buttons, ${((Date.now() - t) / 1000).toFixed(1)}s`);
        await page.context().close();
      }
    }),
  );
} catch (e) {
  problems.push(String(e.message || e));
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    server.kill();
    await new Promise((done) => server.once('exit', done));
  }
  await pool.end();
  await admin.query(`DROP DATABASE ${database} WITH (FORCE)`).catch((e) => problems.push(`clean-up: ${e.message}`));
  await admin.end();
  rmSync(built, { recursive: true, force: true });
}

if (verbose && skipped.length) console.log(`Not pressed, gone after a reload:\n- ${skipped.join('\n- ')}`);
if (verbose && pageErrors.size) console.log(`Page errors:\n- ${[...pageErrors].join('\n- ')}`);
const total = [...pressed.values()].reduce((a, b) => a + b, 0);
if (skipped.length > Math.max(3, total / 20))
  problems.push(`${skipped.length} buttons could not be pressed; run with --verbose to see them`);
const sum = `${pressed.size} screens, ${total} buttons pressed, ${Math.round((Date.now() - t0) / 1000)}s`;
if (leaks.size)
  console.error(
    `Vietnamese text on English screens: ${leaks.size}\n${[...leaks].map(([text, where]) => `- "${text}"\n    ${where}`).join('\n')}`,
  );
if (problems.length) console.error(`The check itself had ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
console.log(`${leaks.size || problems.length ? 'FAIL' : 'ok'}: ${sum}`);
process.exit(leaks.size || problems.length ? 1 : 0);
