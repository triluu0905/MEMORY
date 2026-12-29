/* Checks whole sentences as the screen shows them, not their pieces: history lines, toasts, server errors
 * and the static text of the .html pages. Each one runs through the real translator. */
import { expandButtonCalls } from './helpers/button-calls.mjs';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { build } from 'vite';
import { isVietnamese } from './helpers/vietnamese.mjs';

async function load(path) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'no-cookie-banner',
        enforce: 'pre',
        resolveId: (id) => (id.endsWith('/cookie-banner') ? '\0banner' : null),
        load: (id) => (id === '\0banner' ? '' : null),
      },
    ],
    build: { write: false, minify: false, lib: { entry: path, formats: ['es'] } },
  });
  const [{ code }] = result[0].output;
  return import(`data:text/javascript,${encodeURIComponent(code)}`);
}
globalThis.document = {
  documentElement: {},
  title: '',
  querySelector: () => null,
  querySelectorAll: () => [],
  body: { nodeType: 3, nodeValue: ' ' },
};
globalThis.Node = { TEXT_NODE: 3 };
const root = new URL('../', import.meta.url);
const i18n = await load(new URL('src/lib/i18n.ts', root).pathname);
i18n.setLanguage('en');

const walk = async (dir) =>
  (
    await Promise.all(
      (await readdir(new URL(dir, root), { withFileTypes: true })).map((f) =>
        f.isDirectory() ? walk(`${dir}${f.name}/`) : [`${dir}${f.name}`],
      ),
    )
  ).flat();

// Every text an expression can produce. A value that is only known at run time becomes "7".
function texts(node) {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isParenthesizedExpression(node)) return texts(node.expression);
  if (ts.isConditionalExpression(node)) return [...texts(node.whenTrue), ...texts(node.whenFalse)];
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.reduce(
      (heads, span) =>
        heads.flatMap((h) => texts(span.expression).map((v) => h + v + span.literal.text)),
      [node.head.text],
    );
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const right = texts(node.right);
    return texts(node.left).flatMap((a) => right.map((b) => a + b));
  }
  return ['7'];
}

async function untranslated(files, pick) {
  const missing = new Set();
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      expandButtonCalls(await readFile(new URL(file, root), 'utf8')),
      ts.ScriptTarget.Latest,
      true,
    );
    const visit = (node) => {
      for (const expression of pick(node)) {
        for (const text of texts(expression)) {
          const shown = text.replace(/<\/?b>/g, '').trim();
          // A text ending in "·" is only the start of a label ("Bước 2 · pH"); the whole label has its own pattern.
          if (
            !shown.endsWith('·') &&
            isVietnamese(shown) &&
            isVietnamese(i18n.translateText(shown))
          )
            missing.add(`${file}: ${shown}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return [...missing].sort();
}

test('history lines and toasts translate as whole sentences', async () => {
  const calls = new Set(['logA', 'pushUndo', 'toast', 'toastUndo']);
  const files = (await walk('src/')).filter((f) => f.endsWith('.ts'));
  const missing = await untranslated(files, (n) =>
    ts.isCallExpression(n) && calls.has(n.expression.getText()) && n.arguments[0]
      ? [n.arguments[0]]
      : [],
  );
  assert.deepEqual(missing, []);
});

// Not screen text: e-mails (written in Vietnamese for now) and command-line tools.
const NOT_ON_SCREEN = new Set([
  'server/outbox.ts',
  'server/split-projects.ts',
  'server/backfill-projects.ts',
  'server/chemical-seed.ts',
]);

test('every message the server sends has an English form', async () => {
  const files = (await walk('server/')).filter((f) => f.endsWith('.ts') && !NOT_ON_SCREEN.has(f));
  const missing = await untranslated(files, (n) => {
    if (ts.isImportDeclaration(n)) return [];
    // A literal, template or join that is not itself a piece of a bigger join.
    const whole =
      ts.isStringLiteralLike(n) ||
      ts.isTemplateExpression(n) ||
      (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken);
    let parent = n.parent;
    while (parent && ts.isParenthesizedExpression(parent)) parent = parent.parent;
    const inside =
      parent &&
      ((ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
        ts.isTemplateSpan(parent));
    return whole && !inside ? [n] : [];
  });
  assert.deepEqual(missing, []);
});

test('static text of every .html page has an English form', async () => {
  const missing = new Set();
  for (const file of (await readdir(root)).filter((f) => f.endsWith('.html'))) {
    const html = expandButtonCalls(await readFile(new URL(file, root), 'utf8'))
      .replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, '')
      // A data-lang="vi" block is hidden in English and has its own data-lang="en" twin.
      .replace(/<div data-lang="vi">[\s\S]*?<\/div>/g, '');
    const found = [
      ...html.matchAll(/>([^<>]+)</g),
      ...html.matchAll(/(?:placeholder|title|aria-label|alt)="([^"]+)"/g),
    ];
    for (const [, raw] of found) {
      const text = raw
        .replace(/&amp;/g, '&')
        .replace(/\s*\n\s*/g, ' ')
        .trim();
      // "Trang chủ / Home" already shows both languages.
      if (!/ \/ [A-Z]/.test(text) && isVietnamese(text) && isVietnamese(i18n.translateText(text)))
        missing.add(`${file}: ${text}`);
    }
  }
  assert.deepEqual([...missing], []);
});

// Labels built at run time, which no scan of the source can see whole.
test('composed history labels translate completely', () => {
  for (const label of [
    'Bước 1 · Hóa chất 2 · Nồng độ',
    'Bước 7 · Quy trình',
    'Tạo dự án Dự án mới 2',
    'Tạo dự án con Dự án mới 3',
  ]) {
    assert.ok(!isVietnamese(i18n.translateText(label)), `${label} -> ${i18n.translateText(label)}`);
  }
});
