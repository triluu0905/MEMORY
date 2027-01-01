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
    { name: 'Hiệu suất chiết (bản sao)' },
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

test('a copy of a typed name keeps the name and translates the ending the app added', () => {
  assert.equal(i18n.translateText('Hiệu suất chiết (bản sao)'), 'Hiệu suất chiết (copy)');
  assert.equal(i18n.translateText('Xóa · Hiệu suất chiết'), 'Delete · Hiệu suất chiết');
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

// Elements as the page translation sees them: text nodes, attributes, input values and a parent chain.
class Element {
  constructor({ no = false, attrs = {}, value, children = [] } = {}) {
    Object.assign(this, { nodeType: 1, no, attrs, value, children, type: 'text', parentElement: null });
    for (const child of children) child.parentElement = this;
  }
  closest() {
    return this.no ? this : (this.parentElement?.closest() ?? null);
  }
  getAttribute(name) {
    return this.attrs[name] ?? null;
  }
  setAttribute(name, value) {
    this.attrs[name] = value;
  }
}
class HTMLInputElement extends Element {}
const text = (nodeValue) => ({ nodeType: 3, nodeValue, parentElement: null });
const box = (value, no) => new Element({ no, children: [text(value)] });

function translatePage(...children) {
  const flat = (node) => (node.children ?? []).flatMap((child) => [child, ...flat(child)]);
  Object.assign(globalThis, { Element, HTMLInputElement, NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 } });
  document.createTreeWalker = (root, show) => {
    const nodes = flat(root).filter((node) => (show === 4) === (node.nodeType === 3));
    return { nextNode: () => nodes.shift() ?? null };
  };
  const old = document.body;
  document.body = new Element({ children });
  i18n.setLanguage('en');
  document.body = old;
}

test('a built-in label translates even when a custom field has the same name', () => {
  const [label, name, unit] = [box('Nhiệt độ'), box('Nhiệt độ', true), box('ngày', true)];
  translatePage(label, name, unit);
  assert.notEqual(label.children[0].nodeValue, 'Nhiệt độ');
  assert.equal(name.children[0].nodeValue, 'Nhiệt độ');
  assert.equal(unit.children[0].nodeValue, 'ngày');
});

test('a field input keeps its value, saved or still being typed, and its hint translates', () => {
  const input = (value, attrs) => new HTMLInputElement({ no: true, value, attrs });
  const saved = input('Khối lượng', { placeholder: 'Tên trường' });
  const draft = input('Ghi chú', { placeholder: 'Đơn vị' });
  translatePage(saved, draft);
  assert.equal(saved.value, 'Khối lượng');
  assert.equal(draft.value, 'Ghi chú');
  assert.equal(saved.attrs.placeholder, 'Field name');
  assert.equal(draft.attrs.placeholder, 'Unit');
});

test('text also typed outside custom fields stays as written everywhere', () => {
  const name = box('Chuẩn độ');
  translatePage(name);
  assert.equal(name.children[0].nodeValue, 'Chuẩn độ');
});
