/* Clipped dropdown text check (Memory UI Checks M17). Needs the app server running (npm start) and DATABASE_URL in .env.
 *   npm run check:clipped
 * It creates a throwaway verified user with tests/fixtures/density-project.json, then measures every dropdown on
 * the Experiments table, the result and condition dialogs, and every calculator, at desktop and phone width.
 * Every option is measured, not only the selected one. Phone width also uses the 16px field text of touch screens.
 * No screenshots: a passing run prints one line, a failing run lists only the cut labels. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import pg from 'pg';

const file = (p) => new URL('../' + p, import.meta.url).pathname;
const env = Object.fromEntries(readFileSync(file('.env'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const base = process.env.MEMORY_BASE || `http://127.0.0.1:${env.PORT || 3000}`;
// cwd is a temp folder: playwright-cli writes its log files into the folder it runs from.
const cli = (...args) => execFileSync('playwright-cli', ['-s=clipped', ...args], { cwd: tmpdir(), encoding: 'utf8', maxBuffer: 1 << 26 });
const ev = (fn) => { const m = cli('eval', fn).match(/### Result\n([\s\S]*?)(?:\n### |\s*$)/); return m ? JSON.parse(m[1]) : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* A native select is measured with a canvas (it reports no overflow of its own). An enhanced unit button
 * (select-menu.ts) gets each option written into its label. */
const MEASURE = `() => {
  const g = document.createElement('canvas').getContext('2d'), cut = []; let seen = 0;
  const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  const where = (e) => (e.closest('dialog,.modal') ? 'hộp thoại' : e.closest('.vr') ? 'ô biến' : e.closest('.cmr') ? 'ô hóa chất' : 'màn hình');
  for (const s of document.querySelectorAll('select')) {
    if (!shown(s) || s.dataset.menuOn !== undefined) continue;
    seen++;
    const cs = getComputedStyle(s);
    g.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const room = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    for (const o of s.options) if (g.measureText(o.textContent).width > room + 0.5) cut.push(where(s) + ': ' + o.textContent);
  }
  for (const s of document.querySelectorAll('.qr select[data-menu-on], .cmr select[data-menu-on]')) {
    const b = s.nextElementSibling, t = b && b.querySelector('.sm-txt');
    if (!t || !shown(b)) continue;
    seen++;
    const old = t.textContent;
    const labels = s.dataset.options ? s.dataset.options.split('|') : [...s.options].map((o) => o.textContent);
    for (const o of labels) { t.textContent = o; if (t.scrollWidth > t.clientWidth) cut.push(where(b) + ': ' + o); }
    t.textContent = old;
  }
  return { seen, cut };
}`;
const TOUCH = `() => { const s = document.createElement('style'); s.textContent = 'input,select,textarea,.qr input{font-size:16px!important}'; document.head.append(s); return true; }`;
/* Self-test: a select far too narrow for its option. If this is not reported, a "pass" means nothing. */
const PLANT = `() => { const s = document.createElement('select'); s.innerHTML = '<option>chữ-mẫu-rất-dài</option>'; s.style.width = '30px'; document.querySelector('#view').append(s); return true; }`;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || env.DATABASE_URL });
let userId = null;
const found = new Map();
const problems = [];
let screens = 0;
try {
  try { await fetch(`${base}/api/health`); } catch { throw new Error(`No app server at ${base}. Start it first (npm start), or set MEMORY_BASE.`); }
  const call = async (path, method = 'GET', body, cookie) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', origin: base, ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const reg = await call('/api/register', 'POST', { name: 'Clip check', email: `clipped-${Date.now()}@example.test`, password: `clip-${Math.random().toString(36).slice(2)}-pw` });
  if (reg.status !== 200) throw new Error(`register failed: ${reg.status}${reg.status === 429 ? ' (too many sign-ups from this address; wait before running again)' : ''}`);
  userId = reg.data.user.id;
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [userId]);
  const project = JSON.parse(readFileSync(file('tests/fixtures/density-project.json'), 'utf8'));
  const ws = await call('/api/workspace', 'GET', undefined, reg.cookie);
  const put = await call('/api/workspace', 'PUT', { data: { charts: [], ...ws.data?.data, projects: [project] }, revision: ws.data.revision, baseHashes: ws.data.hashes }, reg.cookie);
  if (put.status !== 200) throw new Error(`loading the fixture failed: ${put.status}`);

  try { cli('close'); } catch { /* no open session */ }
  cli('open', `${base}/login.html`);
  cli('localstorage-set', 'memory.cookie-notice', '1');
  cli('cookie-set', 'memory_session', reg.cookie.split('=')[1], `--domain=${new URL(base).hostname}`, '--path=/', '--httpOnly');

  for (const v of [{ name: 'desktop', w: 1280, h: 900 }, { name: 'phone', w: 375, h: 812 }]) {
    cli('resize', String(v.w), String(v.h));
    const measure = (screen) => {
      if (v.name === 'phone') ev(TOUCH);
      const out = ev(MEASURE);
      if (!out) throw new Error(`${v.name} ${screen}: nothing measured`);
      screens++;
      for (const c of out.cut) { const k = `${v.name} ${c}`; if (!found.has(k)) found.set(k, screen); }
      return out.seen;
    };
    const open = async (hash) => { cli('goto', `${base}/app.html#/${hash}`); cli('reload'); await sleep(900); };
    const work = `project/${project.id}/work`;
    await open(work);
    if (!measure('bảng thí nghiệm')) problems.push(`${v.name}: bảng thí nghiệm không có ô chọn nào, sửa tests/ui-clipped.mjs`);
    for (const [act, label] of [['res', 'hộp Kết quả'], ['cond', 'hộp Điều kiện']]) {
      await open(work);
      if (!ev(`() => { const b = document.querySelector('[data-act="${act}"]'); if (b) b.click(); return !!b; }`)) { problems.push(`${v.name}: không thấy nút mở ${label}`); continue; }
      await sleep(500);
      measure(label);
    }
    await open('calc');
    const count = ev(`() => document.querySelectorAll('.clist a.ci').length`) || 0;
    if (count < 5) problems.push(`${v.name}: chỉ thấy ${count} công cụ tính, sửa tests/ui-clipped.mjs`);
    let calcSelects = 0;
    for (let i = 0; i < count; i++) {
      // Click the link like a user: the address format belongs to the router, not to this check.
      const link = ev(`() => { const a = document.querySelectorAll('.clist a.ci')[${i}]; if (!a) return null; const name = a.textContent.trim(); a.click(); return name; }`);
      if (!link) { problems.push(`${v.name}: không mở được công cụ tính thứ ${i + 1}`); break; }
      await sleep(150);
      calcSelects += measure(link);
      // The unit converter shows one quantity at a time: visit each.
      const dims = ev(`() => [...document.querySelectorAll('[data-act="ucDim"]')].map((b) => b.dataset.k)`) || [];
      for (const d of dims) { ev(`() => { document.querySelector('[data-act="ucDim"][data-k="${d}"]').click(); return true; }`); calcSelects += measure(`${link} ${d}`); }
    }
    if (!calcSelects) problems.push(`${v.name}: công cụ tính không có ô chọn nào, sửa tests/ui-clipped.mjs`);
  }
  ev(PLANT);
  if (!ev(MEASURE).cut.some((c) => c.includes('chữ-mẫu'))) problems.push('tự kiểm tra: không bắt được ô chọn bị cắt đã cài sẵn');
  for (const [k, screen] of found) problems.push(`${k} (${screen})`);
} catch (e) {
  problems.push(String(e.message || e));
} finally {
  try { cli('close'); } catch { /* already closed */ }
  if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  await pool.end();
}
if (problems.length) { console.error(`Chữ bị cắt: ${problems.length} lỗi\n- ` + problems.join('\n- ')); process.exit(1); }
console.log(`Chữ bị cắt: không có, đã đo ${screens} lượt màn hình.`);
