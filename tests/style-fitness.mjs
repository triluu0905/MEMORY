import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const lines = (text) => text.split('\n').length;

// Known debt, listed so the check fails on any new offender and on any exception that is no longer needed.
const INLINE_STYLE_DEBT = [
  'forgot-password.html',
  'index.html',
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
  'pa-inh',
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
