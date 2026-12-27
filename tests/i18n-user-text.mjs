/* The language switch translates page text. Text the user typed must stay as written, even when it equals an
 * interface string (a project named "Chuẩn độ" showed as "Titration"). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'vite';

async function load(path) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    // The cookie banner draws itself on import and needs a real page.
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
const i18n = await load(new URL('../src/lib/i18n.ts', import.meta.url).pathname);
const { userText } = await load(new URL('../src/lib/user-text.ts', import.meta.url).pathname);

const workspace = {
  projects: [
    {
      name: 'Chuẩn độ',
      samples: [
        { code: 'Kết quả', steps: [{ note: 'Hiệu suất', values: { fa: { v: 'Khối lượng' } } }] },
      ],
    },
    {
      name: 'Dự án mới',
      processes: [
        {
          name: 'Quy trình chung',
          steps: [{ fields: [{ id: 'fa', name: 'Nhiệt độ', unit: 'ngày' }] }],
        },
      ],
    },
  ],
};
i18n.setLanguage('en');
i18n.keepUserText(() => userText(workspace));

test('translation leaves user text as written', () => {
  for (const typed of ['Chuẩn độ', 'Kết quả', 'Hiệu suất'])
    assert.equal(i18n.translateText(typed), typed);
});

test('the name and unit of a custom field stay as written', () => {
  for (const typed of ['Nhiệt độ', 'ngày']) assert.equal(i18n.translateText(typed), typed);
});

test('text typed as the value of a custom field stays as written', () => {
  assert.equal(i18n.translateText('Khối lượng'), 'Khối lượng');
});

test('a user name stays as written inside a joined sentence', () => {
  assert.equal(i18n.translateText('Xóa · Chuẩn độ'), 'Delete · Chuẩn độ');
});

test('names the app gives and interface text still translate', () => {
  assert.equal(i18n.translateText('Dự án mới'), 'New project');
  assert.equal(i18n.translateText('Quy trình chung'), 'General procedure');
  assert.equal(
    i18n.translateText('Quy trình chung (bản sao) (bản sao) · 3 bước'),
    'General procedure (copy) (copy) · 3 steps',
  );
  assert.equal(i18n.translateText('Xóa'), 'Delete');
});

test('a custom field in the sample history keeps its name, even an interface word', () => {
  assert.equal(
    i18n.translateText('Bước 2 · Trường riêng · Nhiệt độ'),
    'Step 2 · Custom field · Nhiệt độ',
  );
  assert.equal(
    i18n.translateText('Step 2 · Custom field · Nhiệt độ'),
    'Step 2 · Custom field · Nhiệt độ',
  );
});
