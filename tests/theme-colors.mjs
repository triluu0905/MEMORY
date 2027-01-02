// Light and dark theme colors (M21 in Memory UI Checks). Static: reads source, needs no browser.
// Fails on three mistakes:
//   light-bg  a fixed light background, which stays light in the dark theme;
//   pair      text and background of one rule that are readable in light but not in dark;
//   text      a text, fill or stroke color readable on the light card but not on the dark card.
// It reads one rule at a time, so it cannot see a background set by a parent element.
// An intended case goes into ALLOW with a reason; an entry that no longer matches also fails.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const MIN = 3;

// Key: "file|selector or snippet|mistake".
const BRAND = 'white on the brand cyan fill; the same choice in both themes';
const PAPER = 'SVG with its own white background, exported as a picture';
const ALLOW = {
  'src/styles/calc.css|.pill.on|pair': BRAND,
  'src/styles/calc.css|.vr.tgt label i|pair': BRAND,
  'src/styles/components.css|.btn.cy|pair': BRAND,
  'src/styles/project.css|.sumbtn.empty|pair': BRAND,
  'src/styles/project.css|.pbtn|pair': BRAND,
  'src/styles/shell.css|.side>.sidetog:hover|pair': BRAND,
  'src/styles/menu.css|.chart .gl|text': 'grid line, faint on purpose',
  'src/lib/auth-language.ts|background:#fff|light-bg': 'sign-in pages have no dark theme',
  'src/lib/auth-language.ts|color:#1f2937|text': 'sign-in pages have no dark theme',
  'src/workspace/analysis/analysis-spectrum.ts|fill="#334155|text': PAPER,
  'src/workspace/analysis/analysis-spectrum.ts|fill="#0f172a|text': PAPER,
  'src/workspace/calc/chart-plot.ts|fill="#13292A|text': PAPER,
  'src/workspace/calc/chart-plot.ts|stroke="#13292A|text': PAPER,
  'src/workspace/calc/chart-plot.ts|fill="#2E3F3D|text': PAPER,
  'src/workspace/calc/chart-plot.ts|fill="#1B3F3B|text': PAPER,
};

// Stylesheets for paper and for pages that have no dark theme.
const SKIP = new Set(['report.css', 'report-templates.css', 'report-print.css', 'auth-card.css', 'landing.css', 'policy.css']);

const block = (css, selector) => {
  const at = css.indexOf(selector + '{');
  return css.slice(at + selector.length + 1, css.indexOf('}', at));
};
const vars = (body) =>
  Object.fromEntries(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1], m[2].trim()]),
  );

async function themes() {
  const css = (await read('src/styles/tokens.css')).replace(/\/\*[\s\S]*?\*\//g, '');
  const light = vars(block(css, ':root'));
  return { light, dark: { ...light, ...vars(block(css, ':root[data-theme=dark]')) } };
}

const COLOR =
  /var\(\s*--[\w-]+\s*(?:,[^()]*)?\)|#[0-9a-fA-F]{3,8}\b|rgba?\((?:[^()]|\([^()]*\))*\)|\bwhite\b|\bblack\b/g;

function parse(token, theme) {
  const v = token.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)$/);
  if (v) {
    const next = theme[v[1]] ?? v[2];
    return next ? parse(next.trim(), theme) : null;
  }
  if (token === 'white') return [255, 255, 255, 1];
  if (token === 'black') return [0, 0, 0, 1];
  if (token.startsWith('#')) {
    let h = token.slice(1);
    if (h.length < 6) h = [...h].map((c) => c + c).join('');
    const n = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return [...n, h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1];
  }
  const inner = token
    .slice(token.indexOf('(') + 1, -1)
    .replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, k) => theme[k]);
  const n = inner.split(',').map(Number);
  return n.some(Number.isNaN) || n.length < 3 ? null : [n[0], n[1], n[2], n[3] ?? 1];
}

const over = (top, under) =>
  [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
const luminance = (c) => {
  const [r, g, b] = c.slice(0, 3).map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const tokens = (value) => (value ?? '').match(COLOR) ?? [];
const fixedLight = (token, t) => {
  if (token.startsWith('var(')) return false;
  const c = parse(token, t.light);
  return !!c && c[3] >= 0.5 && luminance(c) > 0.6;
};

// Worst contrast of the text over every background stop, drawn on the theme's card.
function ratio(fg, bgs, theme) {
  const card = parse(theme['--card'], theme);
  const stops = bgs.length ? bgs : ['var(--card)'];
  const all = stops.map((b) => {
    const parsed = parse(b, theme);
    if (!parsed) return Infinity;
    const bg = over(parsed, card);
    const text = parse(fg, theme);
    return text ? contrast(over(text, bg), bg) : Infinity;
  });
  return Math.min(...all);
}
const darkOnly = (fg, bgs, t) => {
  const dark = ratio(fg, bgs, t.dark);
  return dark < MIN && dark < ratio(fg, bgs, t.light);
};

function scanCss(file, source, t) {
  const found = [];
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, rawSelector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rawSelector.split(';').pop().trim();
    if (selector.includes('data-theme')) continue;
    const decl = Object.fromEntries(
      [...body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*((?:url\("[^"]*"\)|[^;])+)/g)].map((m) => [
        m[1],
        m[2],
      ]),
    );
    const bgs = tokens(decl['background-color'] ?? decl.background);
    const add = (kind, what) => found.push({ key: `${file}|${selector}|${kind}`, what });
    if (bgs.some((b) => fixedLight(b, t))) add('light-bg', bgs.join(' '));
    for (const prop of ['color', 'fill', 'stroke']) {
      const [fg] = tokens(decl[prop]);
      if (fg && darkOnly(fg, bgs, t))
        add(bgs.length ? 'pair' : 'text', `${prop} ${fg} ${bgs.join(' ')}`);
    }
  }
  return found;
}

// Colors written inside TypeScript: style="..." strings and SVG attributes.
function scanTs(file, source, t) {
  const found = [];
  const add = (match, kind) => found.push({ key: `${file}|${match}|${kind}`, what: match });
  for (const m of source.matchAll(/background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,8}\b|white)/g))
    if (fixedLight(m[1], t)) add(m[0], 'light-bg');
  for (const m of source.matchAll(
    /(?<![-\w])(?:color\s*:\s*|(?:fill|stroke)=")(#[0-9a-fA-F]{3,8}\b)/g,
  ))
    if (darkOnly(m[1], [], t)) add(m[0], 'text');
  return found;
}

async function walk(dir) {
  const out = [];
  for (const e of await readdir(new URL(dir, root), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...(await walk(dir + e.name + '/')));
    else out.push(dir + e.name);
  }
  return out;
}

async function scanAll() {
  const t = await themes();
  const found = [];
  for (const path of await walk('src/')) {
    const name = path.split('/').pop();
    if (path.endsWith('.css') && !SKIP.has(name) && name !== 'tokens.css')
      found.push(...scanCss(path, await read(path), t));
    else if (path.endsWith('.ts')) found.push(...scanTs(path, await read(path), t));
  }
  return found;
}

test('the check catches each planted mistake', async () => {
  const t = await themes();
  const kinds = (css) => scanCss('x.css', css, t).map((f) => f.key.split('|')[2]);
  assert.deepEqual(kinds('.a{background:linear-gradient(120deg,#F0FAF9,#E7F4F0)}'), ['light-bg']);
  assert.deepEqual(kinds('.a{background:var(--ink);color:#fff}'), ['pair']);
  assert.deepEqual(kinds('.a{background:var(--amber2);color:#7A5A16}'), ['pair']);
  assert.deepEqual(kinds('.a{color:var(--g700)}'), ['text']);
  assert.deepEqual(kinds('.a{background:var(--card);color:var(--ink)}'), []);
});

test('colors stay readable in the light and the dark theme', async () => {
  const found = await scanAll();
  const fresh = found.filter((f) => !(f.key in ALLOW)).map((f) => `${f.key}  (${f.what})`);
  assert.deepEqual(
    fresh,
    [],
    'use a theme color from tokens.css, or add the line to ALLOW with a reason',
  );
  const stale = Object.keys(ALLOW).filter((k) => !found.some((f) => f.key === k));
  assert.deepEqual(stale, [], 'fixed already: delete from ALLOW');
});
