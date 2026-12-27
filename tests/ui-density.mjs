/* UI density check (Memory UI Checks M14). Needs the app server running (npm start) and DATABASE_URL in .env.
 *   npm run check:density            run the rules and compare screenshots with the approved ones
 *   npm run check:density -- --update   approve the current screen: write new screenshots and button counts
 *   npm run check:density -- --verbose  also print button counts and screenshot differences
 * It creates a throwaway verified user, loads tests/fixtures/density-project.json into that user's workspace,
 * opens the Experiments tab at desktop and phone width in a separate Playwright browser (playwright-cli),
 * runs tests/density-audit.js, and deletes the user at the end. Nothing in your own workspace is touched.
 * Fails when: a rule finds something not listed as debt, a region shows more buttons than its budget,
 * or a screenshot differs from the approved one. Open tests/ui-snapshots/compare.html to see before and after. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import pg from 'pg';

const root = new URL('../', import.meta.url);
const file = (p) => new URL(p, root).pathname;
const update = process.argv.includes('--update');
const verbose = process.argv.includes('--verbose');
const env = Object.fromEntries(readFileSync(file('.env'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
const base = process.env.MEMORY_BASE || `http://127.0.0.1:${env.PORT || 3000}`;
const WIDTHS = [{ name: 'desktop', w: 1280, h: 900 }, { name: 'phone', w: 375, h: 812 }];
const BUDGET = file('tests/density-budget.json');
const SNAP = file('tests/ui-snapshots/');
const MAX_DIFF = 0.002; // share of pixels that may differ (font smoothing); anything above needs review

const cli = (...args) => execFileSync('playwright-cli', ['-s=density', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
const result = (out) => { const m = out.match(/### Result\n([\s\S]*?)(?:\n### |\s*$)/); return m ? JSON.parse(m[1]) : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* Self-test: plant one defect per rule into the live page. The audit must report every one, or the audit
 * itself is broken (markup renamed, rule weakened) and its "pass" means nothing. */
const PLANT = `() => {
  const t = document.querySelector('#view table.lab'); if (!t) return false;
  const th = document.createElement('th'); th.textContent = 'Cột thử'; t.querySelector('thead tr').append(th);
  const heads = t.querySelectorAll('thead th').length;
  for (const r of t.querySelectorAll('tbody tr[data-sid]')) if (r.cells.length === heads - 1) {
    const td = r.insertCell(); td.innerHTML = '<button class="btn sm icon"><svg class="i"><use href="#i-plus"/></svg></button>';
  }
  const row = t.querySelector('tbody tr[data-sid]');
  const box = document.createElement('div'); box.className = 'planted';
  box.innerHTML = '<input value="" placeholder="0"><select><option>g</option></select>';
  row.cells[1].append(box);
  const label = document.createElement('span'); label.textContent = t.querySelectorAll('thead th')[1].textContent.trim(); row.cells[1].append(label);
  const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = 'Nút thử'; document.querySelector('#view .wtool').append(b);
  return true;
}`;

/* Minimal PNG reader for Playwright screenshots (8-bit RGB or RGBA, not interlaced). */
function png(path) {
  const b = readFileSync(path);
  let o = 8, w = 0, h = 0, type = 0; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), tag = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (tag === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error(`${path}: unsupported PNG`); }
    if (tag === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, up = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      px[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  return { w, h, bpp, px };
}
function diff(a, b) {
  const A = png(a), B = png(b);
  if (A.w !== B.w || A.h !== B.h) return 1;
  let n = 0;
  for (let i = 0; i < A.w * A.h; i++) {
    for (let k = 0; k < 3; k++) if (Math.abs(A.px[i * A.bpp + k] - B.px[i * B.bpp + k]) > 24) { n++; break; }
  }
  return n / (A.w * A.h);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || env.DATABASE_URL });
let userId = null;
const problems = [];
let selftest = 'chưa chạy';
try {
  try { await fetch(`${base}/api/health`); } catch { throw new Error(`No app server at ${base}. Start it first (npm start), or set MEMORY_BASE.`); }
  const call = async (path, method = 'GET', body, cookie) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', origin: base, ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  };
  const email = `density-${Date.now()}@example.test`;
  const reg = await call('/api/register', 'POST', { name: 'Density check', email, password: `density-${Math.random().toString(36).slice(2)}-pw` });
  if (reg.status !== 200) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.data)}`);
  userId = reg.data.user.id;
  await pool.query('UPDATE users SET email_verified_at=now() WHERE id=$1', [userId]);
  const cookie = reg.cookie;
  const project = JSON.parse(readFileSync(file('tests/fixtures/density-project.json'), 'utf8'));
  const ws = await call('/api/workspace', 'GET', undefined, cookie);
  const data = { charts: [], ...ws.data?.data, projects: [project] };
  const put = await call('/api/workspace', 'PUT', { data, revision: ws.data.revision, baseHashes: ws.data.hashes }, cookie);
  if (put.status !== 200) throw new Error(`loading the fixture failed: ${put.status} ${JSON.stringify(put.data)}`);

  const audit = readFileSync(file('tests/density-audit.js'), 'utf8').replace(/^\/\*[\s\S]*?\*\/\s*/, '').trim();
  const budget = existsSync(BUDGET) ? JSON.parse(readFileSync(BUDGET, 'utf8')) : { debt: [], counts: {} };
  const host = new URL(base).hostname;
  mkdirSync(SNAP + 'current', { recursive: true }); mkdirSync(SNAP + 'baseline', { recursive: true });
  try { cli('close'); } catch { /* no open session */ }
  cli('open', `${base}/login.html`);
  cli('localstorage-set', 'memory.cookie-notice', '1');
  cli('localstorage-set', 'memory.lang', 'vi');
  cli('cookie-set', 'memory_session', cookie.split('=')[1], `--domain=${host}`, '--path=/', '--httpOnly');
  cli('set-color-scheme', 'light');
  cli('set-reduced-motion', 'reduce');
  const counts = {};
  const shots = [];
  const found = new Set();
  const expectedRows = project.samples.reduce((n, x) => n + x.steps.length, 0);
  for (const v of WIDTHS) {
    cli('resize', String(v.w), String(v.h));
    cli('goto', `${base}/app.html#/project/${project.id}/work`);
    await sleep(1500);
    cli('mousemove', '1', '1');
    cli('eval', '() => { document.activeElement && document.activeElement.blur(); return true; }');
    const out = result(cli('eval', audit));
    if (!out) throw new Error(`${v.name}: the audit returned nothing; is the Experiments table on screen?`);
    // Guard against a false pass: the rules must have read the whole fixture table.
    if (out.seen.rows !== expectedRows || out.seen.columns < 4 || out.seen.fields < expectedRows * 2)
      problems.push(`${v.name} bộ kiểm tra chỉ đọc được ${out.seen.rows}/${expectedRows} hàng, ${out.seen.columns} cột, ${out.seen.fields} ô nhập: mã bảng đã đổi, sửa tests/density-audit.js trước khi tin kết quả`);
    for (const f of out.findings) found.add(`${f.rule}|${f.where}`);
    counts[v.name] = out.counts;
    for (const f of out.findings) {
      const known = budget.debt.some((d) => d.rule === f.rule && d.where === f.where);
      if (!known) problems.push(`${v.name} ${f.rule} [${f.where}] ${f.text}`);
    }
    for (const [region, n] of Object.entries(out.counts)) {
      const max = budget.counts[v.name]?.[region];
      if (!update && max !== undefined && n > max) problems.push(`${v.name} D3 [${region}] ${n} nút đang hiện, giới hạn là ${max}`);
    }
    const name = `work-${v.name}.png`;
    cli('screenshot', `--filename=${SNAP}current/${name}`);
    const approved = `${SNAP}baseline/${name}`;
    if (update || !existsSync(approved)) { copyFileSync(`${SNAP}current/${name}`, approved); shots.push({ name, share: 0, fresh: true }); continue; }
    const share = diff(approved, `${SNAP}current/${name}`);
    shots.push({ name, share });
    if (share > MAX_DIFF) problems.push(`${v.name} ảnh khác ảnh đã duyệt ${(share * 100).toFixed(2)}%: xem tests/ui-snapshots/compare.html, rồi chạy --update nếu thay đổi là đúng`);
  }
  // Overview layout (M20). 1920 is here because an empty right side only shows on wide screens.
  const layout = readFileSync(file('tests/overview-layout.js'), 'utf8').replace(/^\/\*[\s\S]*?\*\/\s*/, '').trim();
  for (const w of [1920, 1280, 375]) {
    cli('resize', String(w), '900');
    cli('goto', `${base}/app.html#/project/${project.id}/overview`);
    await sleep(1500);
    const out = result(cli('eval', layout));
    if (!out || out.cards < 3) problems.push(`tổng quan ${w}px: chỉ đọc được ${out?.cards ?? 0} thẻ, sửa tests/overview-layout.js trước khi tin kết quả`);
    for (const f of out?.findings ?? []) problems.push(`tổng quan ${w}px ${f}`);
    cli('screenshot', `--filename=${SNAP}current/overview-${w}.png`, '--full-page');
  }
  // A debt line that no longer matches anything was fixed: remove it so the gap cannot come back unnoticed.
  for (const d of budget.debt) if (!found.has(`${d.rule}|${d.where}`)) problems.push(`tồn đọng ${d.rule} [${d.where}] không còn xuất hiện: xóa dòng này khỏi tests/density-budget.json`);
  // Self-test on the desktop page, after its clean screenshot.
  cli('resize', String(WIDTHS[0].w), String(WIDTHS[0].h));
  cli('goto', `${base}/app.html#/project/${project.id}/work`);
  await sleep(1500);
  cli('mousemove', '1', '1');
  const clean = result(cli('eval', audit));
  if (!result(cli('eval', PLANT))) problems.push('tự kiểm tra: không cài được lỗi mẫu vì không thấy bảng hoặc thanh công cụ');
  else {
    const dirty = result(cli('eval', audit));
    const has = (rule, re) => dirty.findings.some((f) => f.rule === rule && re.test(`${f.where} ${f.text}`));
    const expect = [
      ['D1', has('D1', /Cột thử/), 'cột chỉ có nút'],
      ['D2', has('D2', /"0"/), 'chữ mờ 0 trong ô trống'],
      ['D2', has('D2', /đơn vị/), 'đơn vị cạnh ô trống'],
      ['D4', dirty.findings.length > clean.findings.length && has('D4', /lặp lại tiêu đề/), 'nhãn lặp tiêu đề cột'],
      ['D3', dirty.counts.toolbar === clean.counts.toolbar + 1, 'đếm thêm một nút ở thanh công cụ']
    ];
    for (const [rule, ok, what] of expect) if (!ok) problems.push(`tự kiểm tra: quy tắc ${rule} không bắt được lỗi mẫu "${what}"; sửa tests/density-audit.js`);
    selftest = expect.filter((e) => e[1]).length + '/' + expect.length;
  }
  if (update) writeFileSync(BUDGET, JSON.stringify({ ...budget, counts }, null, 2) + '\n');
  writeFileSync(SNAP + 'compare.html', `<!doctype html><meta charset="utf-8"><title>Ảnh đối chiếu</title>
<style>body{font:14px system-ui;margin:16px}figure{display:inline-block;margin:0 16px 16px 0;vertical-align:top}img{max-width:640px;border:1px solid #ccc}</style>
${shots.map((s) => `<h2>${s.name}: khác ${(s.share * 100).toFixed(2)}%${s.fresh ? ' (ảnh mới được duyệt)' : ''}</h2>
<figure><figcaption>Đã duyệt</figcaption><img src="baseline/${s.name}"></figure><figure><figcaption>Hiện tại</figcaption><img src="current/${s.name}"></figure>`).join('\n')}`);
  // Counts and image shares only when asked or when approving: a passing run prints one line (cheap to read).
  if (verbose || update) console.log(JSON.stringify({ counts, shots, selftest }, null, 1));
} catch (e) {
  problems.push(String(e.message || e));
} finally {
  try { cli('close'); } catch { /* already closed */ }
  if (userId) await pool.query('DELETE FROM users WHERE id=$1', [userId]);
  await pool.end();
}
if (problems.length) { console.error('Độ gọn: ' + problems.length + ' lỗi\n- ' + problems.join('\n- ')); process.exit(1); }
console.log(update ? 'Đã duyệt ảnh và số nút hiện tại.' : `Độ gọn: đạt, tự kiểm tra ${selftest}.`);
