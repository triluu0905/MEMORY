import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { validateSlug, RESERVED_SLUGS, pageForPath, canonicalPath, PAGE_NAMES } from '../dist-server/server/slug.js';
import { slugifyName, uniqueSlug } from '../dist-server/server/workspace-slug.js';
import { isFeatureEnabled, isPlanActive, planWarning, featureMap } from '../dist-server/server/entitlements.js';
import { decideSettlement, planExpiryAfterPayment, canTransition } from '../dist-server/server/payments/rules.js';
import { MockPaymentProvider, assertMockPaymentAllowed, mockPaymentEnabled } from '../dist-server/server/payments/mock.js';
import { getProvider } from '../dist-server/server/payments/index.js';
import { InvalidCallbackError } from '../dist-server/server/payments/provider.js';

test('slug accepts valid values and normalizes ASCII case', () => {
  assert.deepEqual(validateSlug('Lab-A1'), { ok: true, slug: 'lab-a1' });
  assert.deepEqual(validateSlug('  phong-lab  '), { ok: true, slug: 'phong-lab' });
});

test('slug rejects bad input', () => {
  assert.equal(validateSlug(undefined).reason, 'empty');
  assert.equal(validateSlug('   ').reason, 'empty');
  assert.equal(validateSlug('ab').reason, 'length');
  assert.equal(validateSlug('a'.repeat(41)).reason, 'length');
  for (const bad of ['-lab', 'lab-', 'la b', 'lab_x', 'lab/x', 'phòng', '../x', 'Kab']) {
    assert.equal(validateSlug(bad).ok, false, bad);
  }
  assert.equal(validateSlug('admin').reason, 'reserved');
  assert.equal(validateSlug('API').reason, 'reserved');
});

test('every top-level html page is a reserved slug', async () => {
  const pages = (await readdir(new URL('..', import.meta.url))).filter(name => name.endsWith('.html')).map(name => name.slice(0, -5));
  for (const page of pages) assert.ok(RESERVED_SLUGS.has(page), `${page} must be reserved`);
});

test('entitlements: core always on, paid needs an active plan', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const active = { planCode: 'p', planExpiresAt: new Date('2026-02-01T00:00:00Z') };
  const expired = { planCode: 'p', planExpiresAt: new Date('2025-12-31T00:00:00Z') };
  const none = { planCode: null, planExpiresAt: null };
  assert.equal(isFeatureEnabled('core', expired, ['x'], now), true);
  assert.equal(isFeatureEnabled('x', active, ['x'], now), true);
  assert.equal(isFeatureEnabled('x', expired, ['x'], now), false);
  assert.equal(isFeatureEnabled('x', none, ['x'], now), false);
  assert.equal(isPlanActive({ planCode: 'p', planExpiresAt: now }, now), false);
  assert.deepEqual(featureMap(expired, ['x'], now), { x: false });
  assert.equal(planWarning(active, now), 'none');
  assert.equal(planWarning({ planCode: 'p', planExpiresAt: new Date('2026-01-05T00:00:00Z') }, now), 'expiring');
  assert.equal(planWarning(expired, now), 'expired');
  assert.equal(planWarning(none, now), 'none');
});

const order = { id: 'o1', provider: 'mock', providerRef: 'o1', status: 'pending', amount: 100, currency: 'VND' };
const paid = { provider: 'mock', providerRef: 'o1', outcome: 'paid', amount: 100 };

test('settlement applies once and ignores duplicates', () => {
  assert.deepEqual(decideSettlement(order, paid), { action: 'apply', status: 'paid' });
  assert.deepEqual(decideSettlement({ ...order, status: 'paid' }, paid), { action: 'ignore', reason: 'already_settled' });
  assert.deepEqual(decideSettlement({ ...order, status: 'failed' }, paid), { action: 'ignore', reason: 'already_settled' });
  assert.equal(canTransition('pending', 'pending'), false);
});

test('settlement rejects mismatches', () => {
  assert.equal(decideSettlement(order, { ...paid, amount: 99 }).reason, 'amount_mismatch');
  assert.equal(decideSettlement(order, { ...paid, amount: 1.5 }).reason, 'amount_mismatch');
  assert.equal(decideSettlement(order, { ...paid, providerRef: 'zzz' }).reason, 'reference_mismatch');
  assert.equal(decideSettlement({ ...order, providerRef: null }, paid).reason, 'reference_mismatch');
  assert.equal(decideSettlement(order, { ...paid, provider: 'momo' }).reason, 'provider_mismatch');
  assert.deepEqual(decideSettlement(order, { ...paid, outcome: 'failed', amount: 0 }), { action: 'apply', status: 'failed' });
});

test('plan expiry extends or restarts', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  assert.equal(planExpiryAfterPayment(null, now, 30).toISOString(), '2026-01-31T00:00:00.000Z');
  assert.equal(planExpiryAfterPayment(new Date('2025-06-01T00:00:00Z'), now, 30).toISOString(), '2026-01-31T00:00:00.000Z');
  assert.equal(planExpiryAfterPayment(new Date('2026-01-10T00:00:00Z'), now, 30).toISOString(), '2026-02-09T00:00:00.000Z');
  assert.throws(() => planExpiryAfterPayment(null, now, 0), RangeError);
  assert.throws(() => planExpiryAfterPayment(null, now, 1.5), RangeError);
});

test('mock provider is blocked in production and when not enabled', async () => {
  assert.throws(() => assertMockPaymentAllowed({ PAYMENT_MOCK: 'true', NODE_ENV: 'production' }));
  assert.doesNotThrow(() => assertMockPaymentAllowed({ NODE_ENV: 'production' }));
  assert.equal(mockPaymentEnabled({ PAYMENT_MOCK: 'true', NODE_ENV: 'development' }), true);
  assert.throws(() => new MockPaymentProvider({ NODE_ENV: 'development' }));
  assert.throws(() => getProvider('vnpay', {}));
  const mock = getProvider('mock', { PAYMENT_MOCK: 'true' });
  const created = await mock.createPayment(order);
  assert.equal(created.providerRef, 'o1');
  const result = await mock.verifyCallback({ query: {}, headers: {}, body: { orderId: 'o1', result: 'success', amount: 100 } });
  assert.deepEqual(result, paid);
  await assert.rejects(mock.verifyCallback({ query: {}, headers: {}, body: { orderId: 'o1', result: 'maybe', amount: 100 } }), InvalidCallbackError);
  await assert.rejects(mock.verifyCallback({ query: {}, headers: {}, body: { result: 'success', amount: 100 } }), InvalidCallbackError);
  await assert.rejects(mock.verifyCallback({ query: {}, headers: {}, body: { orderId: 'o1', result: 'success', amount: '100' } }), InvalidCallbackError);
});

test('business and admin pages use no browser alert, prompt or confirm (N17)', async () => {
  for (const file of ['pages/business.ts', 'pages/admin.ts']) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.equal(/(^|[^.\w])(alert|prompt|confirm)\s*\(/m.test(source), false, file);
  }
});

test('pages send load failures to error.html and error.html cannot loop or redirect off-site (N22, N24)', async () => {
  for (const file of ['pages/app.ts', 'pages/business.ts', 'pages/admin.ts', 'access/members.ts', 'pages/create-business.ts']) {
    const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.match(source, /from '\.\.\/lib\/fail'/, file);
    assert.equal(/(main|document\.body)\.textContent\s*=\s*(`|String\()/.test(source), false, `${file} writes a raw error`);
  }
  const page = await readFile(new URL('../src/pages/error-page.ts', import.meta.url), 'utf8');
  assert.equal(/fetch\(|request\(/.test(page), false, 'error page must not call the API');
  const failure = await readFile(new URL('../src/lib/failure.ts', import.meta.url), 'utf8');
  assert.match(failure, /safeReturn/);
});

test('small-screen rules exist in shared CSS, dialog and app.html (N25 to N29)', async () => {
  const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
  const shared = await read('src/styles/page.css');
  assert.equal(/input[^{]*\{[^}]*min-width:\s*\d+px/.test(shared), false, 'no fixed min-width on inputs');
  assert.match(shared, /min-width:min\(192px,100%\)/);
  assert.match(shared, /li\{[^}]*flex-wrap:wrap/);
  assert.match(shared, /@media \(max-width:860px\)\{\s*:is\(\.pg,\.mbr\) input,:is\(\.pg,\.mbr\) select,:is\(\.pg,\.mbr\) textarea[^{}]*\{font-size:16px\}\s*\}/);
  assert.match(shared, /@media \(pointer:coarse\)[\s\S]*min-height:44px/);
  for (const page of ['business', 'admin', 'create-business', 'members', 'error']) {
    const html = await read(`${page}.html`);
    assert.match(html, /href="\/src\/styles\/pages\.css"/, page);
    if (page !== 'error') assert.equal(/<style>/.test(html), false, `${page} keeps its own style block`);
    assert.match(html, /name="viewport"/, page);
  }
  const dialog = await read('src/ui/dialog.ts');
  assert.match(dialog, /pointer:coarse/);
  assert.match(dialog, /dialog\.md input\{font-size:16px\}/);
  const { readdir } = await import('node:fs/promises');
  const sheets = (await readdir(new URL('../src/styles/', import.meta.url))).filter(f => f.endsWith('.css') && f !== 'app.css' && f !== 'pages.css');
  const app = (await Promise.all(sheets.map(f => read(`src/styles/${f}`)))).join('\n');
  assert.match(app, /@media \(max-width:860px\) and \(pointer:coarse\)\{input,select,textarea,[^}]*font-size:16px!important/);
  assert.match(app, /@media \(pointer:coarse\)\{\.btn/);
  for (const line of app.split('\n').filter(l => l.includes('100vh'))) {
    const fallbacks = (line.match(/100vh/g) ?? []).length;
    assert.equal((line.match(/100dvh/g) ?? []).length >= fallbacks, true, `100vh without 100dvh: ${line.slice(0, 80)}`);
  }
  assert.match(app, /\.nv \.nm\{[^}]*text-overflow:ellipsis/, 'business nav names are truncated');
  assert.match(app, /\.side:not\(\.on\)\{box-shadow:none\}/, 'closed sidebar casts no shadow');
  assert.match(await read('src/shell/business-nav.ts'), /className = 'nm'/);
});

test('readable paths pick the right page', () => {
  assert.equal(pageForPath('/login'), '/login.html');
  assert.equal(canonicalPath('/login.html'), '/login');
  assert.equal(canonicalPath('/index.html'), '/');
  assert.equal(canonicalPath('/assets/x.html'), null);
  for (const name of PAGE_NAMES) assert.ok(RESERVED_SLUGS.has(name), name);
  assert.equal(pageForPath('/me'), '/app.html');
  assert.equal(pageForPath('/me/members'), '/members.html');
  assert.equal(pageForPath('/me/other'), null);
  assert.equal(pageForPath('/phong-lab'), '/business.html');
  assert.equal(pageForPath('/phong-lab/may-1'), '/app.html');
  assert.equal(pageForPath('/phong-lab/may-1/'), '/app.html');
  assert.equal(pageForPath('/phong-lab/may-1/extra'), null);
  assert.equal(pageForPath('/assets/logo.svg'), null);
  assert.equal(pageForPath('/app.html'), null);
  assert.equal(pageForPath('/api/orgs'), null, 'reserved first segment is never a business');
  assert.equal(pageForPath('/'), null);
});
test('a workspace address may carry an app view', () => {
  assert.equal(pageForPath('/me/projects/348x94d/work'), '/app.html');
  assert.equal(pageForPath('/me/projects/348x94d-mau-be-tong-da-nang/experiments'), '/app.html');
  assert.equal(pageForPath('/phong-lab/may-1/projects/348x94d-' + 'a'.repeat(40) + '/experiments'), '/app.html');
  assert.equal(pageForPath('/me/projects/348x94d'), '/app.html');
  assert.equal(pageForPath('/me/calc/bal'), '/app.html');
  assert.equal(pageForPath('/me/chart'), '/app.html');
  assert.equal(pageForPath('/phong-lab/may-1/projects/348x94d/work'), '/app.html');
  assert.equal(pageForPath('/phong-lab/may-1/trash/'), '/app.html');
  assert.equal(pageForPath('/w/0f8b2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f'), '/app.html');
  assert.equal(pageForPath('/w/0f8b2c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f/projects/a1/output'), '/app.html');
  assert.equal(pageForPath('/w/not-a-uuid'), null, '/w takes only a workspace id');
  assert.equal(pageForPath('/me/members'), '/members.html', 'the members page keeps its address');
  assert.equal(pageForPath('/me/unknown/x'), null, 'only known views');
  assert.equal(pageForPath('/me/projects/a/b/c'), null, 'at most view, id, tab');
  assert.equal(pageForPath('/me/projects/a b'), null);
  assert.equal(pageForPath('/me/projects/x.js'), null, 'a dot means a file');
  assert.equal(pageForPath('/phong-lab/may-1/extra/x'), null);
});
test('workspace slug from a Vietnamese name', () => {
  assert.equal(slugifyName('Phòng Lab Đo Mẫu 1'), 'phong-lab-do-mau-1');
  assert.equal(slugifyName('  !! '), 'workspace-ws');
  assert.equal(slugifyName('ab'), 'ab-ws');
  assert.equal(slugifyName('Members'), 'members-ws');
  assert.ok(slugifyName('x'.repeat(100)).length <= 40);
  assert.equal(uniqueSlug('lab', new Set(['lab', 'lab-2'])), 'lab-3');
  assert.equal(uniqueSlug('lab', new Set()), 'lab');
});
