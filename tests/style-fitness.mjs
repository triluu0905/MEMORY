import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

import { expandButtonCalls } from './helpers/button-calls.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const lines = (text) => text.split('\n').length;

// Known debt, listed so the check fails on any new offender and on any exception that is no longer needed.
const INLINE_STYLE_DEBT = [
  'forgot-password.html',
  'login.html',
  'reset-password.html',
  'signup.html',
];
// Files below were one function per line until prettier (2026-12-21) showed their real size. Split them, then lower these.
const LARGE_FILE_DEBT = {
  'src/lib/paste-grid.ts': 650,
  'src/workspace/project/output.ts': 640,
  'src/workspace/calc/chart-plot.ts': 690,
  'src/workspace/calc/chart-engine.ts': 980,
};
// Classes in markup with no CSS rule: JS hooks, or styles that live elsewhere (report window). A new name here usually means a
// class copied from another project or a beta file, which renders as unstyled HTML (the Trash table bug, 2026-12-13).
const UNSTYLED_CLASS_DEBT = [
  'cch',
  'chem-form',
  'chem-hidden',
  'chem-list',
  'muted',
  'pa-grant',
  'pa-members',
  'res',
  'savedText',
];

test('tokens are defined once, in tokens.css', async () => {
  for (const file of await readdir(new URL('src/styles/', root))) {
    const css = await read(`src/styles/${file}`);
    assert.equal(
      /:root\s*\{/.test(css),
      file === 'tokens.css',
      `${file}: :root belongs only in tokens.css`,
    );
  }
});

test('pages inside the shell do not paint their own chrome', async () => {
  const page = await read('src/styles/page.css');
  assert.equal(
    /body::before|body\s*\{/.test(page),
    false,
    'page.css must not restyle body or fake a topbar',
  );
  for (const rule of page.match(/^[^@\s{}/][^{]*\{/gm) ?? []) {
    assert.match(rule, /\.pg|\.mbr|@keyframes/, `unscoped page rule: ${rule}`);
  }
});

test('html pages keep styles in src/styles', async () => {
  const pages = (await readdir(root)).filter((f) => f.endsWith('.html'));
  const inline = [];
  for (const page of pages) if (/<style[\s>]/.test(await read(page))) inline.push(page);
  assert.deepEqual(
    inline.sort(),
    INLINE_STYLE_DEBT,
    'inline <style> in a page not on the debt list (or debt paid, so shrink the list)',
  );
});

test('every shell page mounts the shared shell', async () => {
  for (const page of ['business', 'admin', 'members-page', 'create-business']) {
    assert.match(
      await read(`src/pages/${page}.ts`),
      /^import '\.\.\/shell\/page-entry';/m,
      `${page}.ts must import the shell first`,
    );
  }
  assert.match(await read('src/pages/app.ts'), /mountAppShell/);
});

test('files stay small enough to hold in mind', async () => {
  const check = async (dir, ext) => {
    for (const file of await readdir(new URL(dir, root), { withFileTypes: true })) {
      if (file.isDirectory()) {
        await check(`${dir}${file.name}/`, ext);
        continue;
      }
      if (!file.name.endsWith(ext)) continue;
      const path = `${dir}${file.name}`;
      const limit = LARGE_FILE_DEBT[path] ?? (ext === '.css' ? 400 : 600);
      assert.ok(
        lines(await read(path)) <= limit,
        `${path} is over ${limit} lines: split it by responsibility`,
      );
    }
  };
  await check('src/', '.ts');
  await check('src/styles/', '.css');
  assert.ok(lines(await read('app.html')) <= 150, 'app.html is markup only');
});

test('every class used in markup has a CSS rule', async () => {
  const walk = async (dir) =>
    (
      await Promise.all(
        (await readdir(new URL(dir, root), { withFileTypes: true })).map((f) =>
          f.isDirectory() ? walk(`${dir}${f.name}/`) : [`${dir}${f.name}`],
        ),
      )
    ).flat();
  const files = await walk('src/');
  const css =
    (await Promise.all(files.filter((f) => f.endsWith('.css')).map(read))).join('\n') +
    (await read('app.html'));
  const defined = new Set([...css.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
  const missing = new Set();
  for (const file of files.filter((f) => f.endsWith('.ts'))) {
    for (const [, list] of (await read(file)).matchAll(/class="([^"]+)"/g)) {
      // Drop a value joined into the string ('a ' + (on ? 'b' : '') + '"'): its variable names are not classes, whatever the spacing.
      const joined = list.replace(/'\s*\+[\s\S]*?\+\s*'/g, "'+'");
      for (const name of joined.split(/\s+/))
        if (/^[a-zA-Z][\w-]*$/.test(name) && !defined.has(name)) missing.add(name);
    }
  }
  assert.deepEqual(
    [...missing].sort(),
    UNSTYLED_CLASS_DEBT,
    'class with no CSS rule: reuse an app class (see app.html and src/styles), or shrink the debt list',
  );
});

// Dropdowns still drawn by the browser, per file. Keep it empty: a new <select> takes data-menu (src/ui/select-menu.ts).
const NATIVE_SELECT_DEBT = {};

test('every dropdown uses the app menu (data-menu)', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/select-menu.ts')
    .map((f) => `src/${f}`);
  const found = {};
  for (const file of files.sort()) {
    const native = [...(await read(file)).matchAll(/<select\b[^>]*>/g)].filter(
      ([tag]) => !tag.includes('data-menu'),
    );
    if (native.length) found[file] = native.length;
  }
  assert.deepEqual(
    found,
    NATIVE_SELECT_DEBT,
    'a <select> without data-menu: add data-menu="1" (src/ui/select-menu.ts), or shrink the debt list',
  );
});

// Screens once wrote their own headers, and they drifted apart (title case, note position, a green hero on the
// account pages; fixed 2026-12-29). Scan all of src, not one class name: the first fix missed every page that used
// <header>. The numbers are detail screens with an editable title, and the report's own document heading.
test('every app screen uses the shared page header', async () => {
  const allowed = {
    'src/ui/page-head.ts': { phead: 1, h1: 1, header: 0 },
    'src/workspace/analysis/analysis-view.ts': { phead: 1, h1: 1, header: 0 },
    'src/workspace/calc/chart.ts': { phead: 1, h1: 0, header: 0 },
    // A card inside the Output tab, not a page title.
    'src/workspace/project/output.ts': { phead: 0, h1: 0, header: 1 },
    'src/workspace/project/project.ts': { phead: 1, h1: 1, header: 0 },
    'src/workspace/export/report.ts': { phead: 0, h1: 1, header: 0 },
    'src/workspace/export/report-article.ts': { phead: 0, h1: 1, header: 0 },
  };
  const found = {};
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `src/${f}`);
  const count = (code, pattern) => (code.match(pattern) ?? []).length;
  for (const file of files.sort()) {
    const code = await read(file);
    const n = {
      phead: count(code, /class="phead[\s"]/g),
      h1: count(code, /<h1[\s>]/g),
      header: count(code, /<header>/g),
    };
    if (n.phead || n.h1 || n.header) found[file] = n;
  }
  assert.deepEqual(
    found,
    allowed,
    'a hand-written page header: use pageHead from src/ui/page-head.ts',
  );
});

// Button classes are written once, in src/ui/button.ts. A screen that types them by hand can invent a new
// variant that no other screen has.
test('button classes come from src/ui/button.ts', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/button.ts')
    .map((f) => `src/${f}`);
  const typed = /class="(btn|x|icon-btn)\b|['`]btn[ '`]|className\s*=\s*['`](btn|x|icon-btn)\b/;
  const bad = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (typed.test(line)) bad.push(`${file}:${i + 1} ${line.trim()}`);
    });
  assert.deepEqual(bad, [], 'use btnClass, btnNames, or xClass from src/ui/button.ts');
});

// Tabs, chips, cards, grips and menu rows are buttons with their own look. The list is closed: a new
// screen reuses one of these or a helper above, and a new look is added here on purpose.
const OWN_LOOK = new Set(
  'an-card an-chip addp addslot avbtn bell burger chip chipt cmu fbtn gdone gt history-close icn lnk nv out pa-note pbtn pchip pgrip pill pline rm rrow sdone set-sec setbtn sfgrip sidetog spc svr tcard tk-it tlh-n trow wsn wsnone zv'.split(
    ' ',
  ),
);
test('no screen invents a new button look', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `src/${f}`);
  const unknown = [];
  for (const file of files.sort())
    for (const m of (await read(file)).matchAll(/<button\b[^<>]*?class="([\w-]+)/g))
      if (!OWN_LOOK.has(m[1])) unknown.push(`${file}: ${m[1]}`);
  assert.deepEqual(
    unknown,
    [],
    'reuse an existing button look, or add the new one here on purpose',
  );
});

// The "+" in a cell has one drawing, addSlot: a hand-typed one drifts in size and color.
test('the add button of a cell comes from src/ui/button.ts', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/button.ts')
    .map((f) => `src/${f}`);
  const bad = [];
  for (const file of files.sort())
    if (/addslot|class="addc\b/.test(await read(file))) bad.push(file);
  assert.deepEqual(bad, [], 'use addSlot from src/ui/button.ts');
});

// Field classes are written once too, in src/ui/field.ts.
test('field classes come from src/ui/field.ts', async () => {
  const typed = /class="(ipt|sel|ta)\b|['`](ipt|sel|ta)[ '`]|className\s*=\s*['`](ipt|sel|ta)\b/;
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/field.ts')
    .map((f) => `src/${f}`);
  const bad = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (typed.test(line)) bad.push(`${file}:${i + 1} ${line.trim()}`);
    });
  assert.deepEqual(bad, [], 'use iptClass, selClass, taClass or taNames from src/ui/field.ts');
});

// Table cells, titles and search boxes are fields with their own look. The list is closed. A field with
// no class takes the page's element rules; those counts are frozen, so a new field names its look.
const OWN_FIELD = new Set('ipt sel ta cma cmu fci hdr pa-q pin ptitle tlcolor txt wsti'.split(' '));
const BARE_FIELDS = {
  'src/access/members.ts': 4,
  'src/chemicals/business-catalog.ts': 3,
  'src/chemicals/business-chemicals.ts': 4,
  'src/pages/admin.ts': 1,
  'src/pages/business.ts': 4,
  'src/pages/create-business.ts': 2,
  'src/pages/settings-page.ts': 4,
  'src/shell/topbar.ts': 1,
  'src/shell/background-panel.ts': 2,
  'src/ui/select-menu.ts': 1,
  'src/workspace/calc/calc-panels.ts': 12,
  'src/workspace/calc/calc.ts': 4,
  'src/workspace/dialogs/dialogs.ts': 4,
  'src/workspace/dialogs/results.ts': 2,
  'src/workspace/project/cells.ts': 1,
  'src/workspace/project/project.ts': 2,
  'src/workspace/samples/paste-grid-ui.ts': 1,
};
test('every new field names its look', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `src/${f}`);
  const tag = /<(input|select|textarea)\b((?:\$\{[^{}]*\}|=>|[^<>])*)/g;
  const unknown = [];
  const over = [];
  for (const file of files.sort()) {
    let bare = 0;
    for (const [, , attrs] of expandButtonCalls(await read(file)).matchAll(tag)) {
      const look = attrs.match(/class="([\w-]+)/)?.[1];
      if (look) {
        if (!OWN_FIELD.has(look)) unknown.push(`${file}: ${look}`);
      } else if (!/type="(checkbox|radio|range|color|file|hidden)"/.test(attrs)) bare += 1;
    }
    if (bare > (BARE_FIELDS[file] ?? 0)) over.push(`${file}: ${bare}`);
  }
  assert.deepEqual(unknown, [], 'reuse an existing field look, or add the new one here on purpose');
  assert.deepEqual(over, [], 'give the field a class from src/ui/field.ts');
});

// Sprite icons are drawn by src/ui/icon.ts. The one exception is the account glyph in the two top bars,
// which the bar's own rule sizes.
test('sprite icons come from src/ui/icon.ts', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/icon.ts' && f !== 'shell/icons.ts')
    .map((f) => `src/${f}`);
  const bad = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (/<svg class=["']i\b|<use href/.test(line) && !line.includes('class="uname"'))
        bad.push(`${file}:${i + 1} ${line.trim()}`);
    });
  assert.deepEqual(bad, [], 'use iconSvg from src/ui/icon.ts');
});

// Dates are written by src/ui/date.ts: one look, a day only, the time only in the change history.
test('dates come from src/ui/date.ts', async () => {
  const own = /toLocale(Date|Time)?String\(|toISOString\(\)\.slice|getFullYear\(/;
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && !['ui/date.ts', 'lib/task-status.ts'].includes(f))
    .map((f) => `src/${f}`);
  const bad = [];
  const timed = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (own.test(line) && file !== 'src/ui/number.ts')
        bad.push(`${file}:${i + 1} ${line.trim()}`);
      if (line.includes('showDateTime') && file !== 'src/workspace/project/history.ts')
        timed.push(`${file}:${i + 1}`);
    });
  assert.deepEqual(bad, [], 'use showDate from src/ui/date.ts, or todayLocal for a stored day');
  assert.deepEqual(timed, [], 'only the change history shows the time');
});

// Numbers are written by src/ui/number.ts, so one value looks the same on every screen.
test('numbers are formatted by src/ui/number.ts', async () => {
  const own = /\.to(Fixed|Precision|Exponential)\(|FractionDigits|SignificantDigits|NumberFormat/;
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/number.ts')
    .map((f) => `src/${f}`);
  const bad = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (own.test(line)) bad.push(`${file}:${i + 1} ${line.trim()}`);
    });
  assert.deepEqual(bad, [], 'use fmt, fixed, sci, coord and others from src/ui/number.ts');
});

// Card headers are built by src/ui/card-head.ts.
test('card headers come from src/ui/card-head.ts', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts') && f !== 'ui/card-head.ts')
    .map((f) => `src/${f}`);
  const bad = [];
  for (const file of files.sort())
    (await read(file)).split('\n').forEach((line, i) => {
      if (/class="ch[" ]/.test(line)) bad.push(`${file}:${i + 1} ${line.trim()}`);
    });
  assert.deepEqual(bad, [], 'use cardHead from src/ui/card-head.ts');
});

// These buttons take their look from a parent rule (segmented controls, menus). The counts are frozen:
// a new button names its class, so a bare one cannot appear with the browser's or a page's default look.
const BARE_BUTTONS = {
  'src/shell/sidebar-html.ts': 2,
  'src/shell/tree-rows.ts': 1,
  'src/workspace/analysis/analysis-view.ts': 1,
  'src/workspace/calc/calc-panels.ts': 1,
  'src/workspace/project/cells.ts': 2,
  'src/workspace/project/overview.ts': 1,
  'src/workspace/project/process-view.ts': 1,
  'src/workspace/project/project.ts': 1,
  'src/workspace/project/sample-view.ts': 1,
};
test('every new button names its look', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `src/${f}`);
  const found = {};
  for (const file of files.sort()) {
    const tags = (await read(file)).matchAll(
      /<button\b((?:\$\{(?:[^{}]|\{[^{}]*\})*\}|=>|[^>])*)>/g,
    );
    const bare = [...tags].filter((m) => !/class|Class\(/.test(m[1])).length;
    if (bare) found[file] = bare;
  }
  assert.deepEqual(
    found,
    BARE_BUTTONS,
    'give the button a class with src/ui/button.ts, or lower the count',
  );
});

// The pages once carried their own copy of the sidebar, which lost items as the workspace one grew (fixed 2026-12-28).
test('the sidebar is written once, and both shells use it', async () => {
  const files = [
    ...(await readdir(new URL('src/', root), { recursive: true }))
      .filter((f) => f.endsWith('.ts'))
      .map((f) => `src/${f}`),
    ...(await readdir(root)).filter((f) => f.endsWith('.html')),
  ];
  const found = [];
  for (const file of files.sort()) {
    const copies = (await read(file)).match(/<aside\b[^>]*\bclass="(?:[^"]*\s)?side(?:\s[^"]*)?"/g);
    for (const _ of copies ?? []) found.push(file);
  }
  const bars = [];
  for (const file of files.sort())
    if (/<header class="top">/.test(await read(file))) bars.push(file);
  assert.deepEqual(bars, ['src/shell/topbar.ts'], 'a second top bar: use topbarHtml()');
  assert.deepEqual(
    found,
    ['src/shell/sidebar-html.ts'],
    'a second sidebar: use SIDEBAR from src/shell/sidebar-html.ts instead of writing another',
  );
  for (const shell of ['app-shell', 'page-shell']) {
    assert.match(
      await read(`src/shell/${shell}.ts`),
      /\$\{SIDEBAR\}/,
      `${shell}.ts must use SIDEBAR`,
    );
    assert.match(
      await read(`src/shell/${shell}.ts`),
      /\$\{topbarHtml\(/,
      `${shell}.ts must use the shared top bar (src/shell/topbar.ts)`,
    );
  }
});

// Text takes a type role (font:var(--t-body), tokens.css), not a new size. These are the sizes written before the
// roles (2026-12-29); each number may only go down. Lower it when a screen moves to the roles.
const RAW_FONT_SIZE_DEBT = {
  'src/lib/auth-language.ts': 1,
  'src/pages/app.ts': 2,
  'src/styles/auth-card.css': 2,
  'src/styles/base.css': 1,
  'src/styles/chart.css': 7,
  'src/styles/components.css': 9,
  'src/styles/dialog.css': 1,
  'src/styles/export.css': 5,
  // The public landing page: marketing sizes, without the text size setting.
  'src/styles/landing.css': 4,
  'src/styles/menu.css': 13,
  'src/styles/page.css': 2,
  'src/styles/policy.css': 4,
  'src/styles/project-tools.css': 7,
  'src/styles/project.css': 38,
  'src/styles/report-print.css': 1,
  'src/ui/cookie-banner.ts': 2,
  'src/ui/dialog.ts': 1,
  'src/workspace/analysis/analysis-spectrum.ts': 6,
  'src/workspace/dialogs/dialogs.ts': 1,
  'src/workspace/samples/paste-grid-ui.ts': 1,
  'src/workspace/shell/menu.ts': 2,
};

// Settings offers four text sizes (tokens.css, --fs). A size without the factor would stay behind when the rest grows.
test('every text size on screen follows the text size setting', async () => {
  // Pages without the setting, and the report, which keeps its size.
  const fixed = new Set(['auth-card.css', 'landing.css', 'policy.css', 'report.css', 'report-templates.css', 'report-print.css']);
  for (const file of (await readdir(new URL('src/styles/', root))).filter(
    (f) => f.endsWith('.css') && !fixed.has(f),
  )) {
    for (const [size] of (await read(`src/styles/${file}`)).matchAll(
      /(?:font-size|font|--tb-\w+|--t-\w+|--fs-ctl):[^;}]*?\dpx[^;}]*/g,
    )) {
      // Touch screens need 16px fields to stop the phone from zooming in; the bare page has one display heading.
      if (/^font-size:(16px|clamp\(32px)/.test(size)) continue;
      assert.match(
        size,
        /var\(--fs/,
        `${file}: "${size}" must be multiplied by var(--fs), or var(--fs-sm) up to 9.6px`,
      );
    }
  }
});

test('no new raw font size: use a type role', async () => {
  const files = (await readdir(new URL('src/', root), { recursive: true }))
    .filter((f) => /\.(css|ts)$/.test(f) && f !== 'styles/tokens.css')
    .map((f) => `src/${f}`);
  const raw = /font-size\s*[:=]\s*["']?(?:calc\(|max\()?[\d.]|font:[^;}"']*?[\d.]+(px|rem|em)/g;
  for (const file of files.sort()) {
    const n = ((await read(file)).match(raw) ?? []).length;
    const limit = RAW_FONT_SIZE_DEBT[file] ?? 0;
    assert.ok(
      n <= limit,
      `${file}: ${n} raw font sizes, allowed ${limit}. Use font:var(--t-caption|body|strong|title|display)`,
    );
  }
});

// The shared dialog once drew its own frame, fields and buttons with its own colors, so all its screens looked
// unlike the rest of the app (fixed 2027-01-02). It builds its elements in code, which the tag checks cannot see.
test('the shared dialog uses the app frame, fields and buttons', async () => {
  const code = await read('src/ui/dialog.ts');
  for (const part of [
    'styles/components.css?inline',
    'styles/dialog.css?inline',
    "from './button'",
    "from './field'",
  ])
    assert.ok(code.includes(part), `src/ui/dialog.ts must use ${part}`);
  assert.deepEqual(code.match(/#[0-9a-f]{3,8}\b/gi), null, 'take colors from tokens.css');
});

// The rule that shows one of the two languages of a page lives in lang.css only.
test('one rule hides the other language', async () => {
  for (const file of (await readdir(new URL('src/styles/', root))).filter((f) => f.endsWith('.css') && f !== 'lang.css')) {
    assert.doesNotMatch(await read(`src/styles/${file}`), /\[data-lang=(vi|en)\]/, `${file}: import lang.css instead`);
  }
});
