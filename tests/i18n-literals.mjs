import { expandButtonCalls } from './helpers/button-calls.mjs';
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { isVietnamese } from './helpers/vietnamese.mjs';

// Scan every Vietnamese string literal in src/**/*.ts, including text joined with + and plain assignments that the
// node-by-node checks in i18n-coverage.mjs cannot see. A piece of text counts as covered when it appears in
// language-map.json or in a pattern of i18n.ts (whole, or as a fragment between the {0} slots).
// Known gaps live in i18n-literals-baseline.json: the test fails only on NEW gaps. Fix a gap, then remove its line.
// Refresh the baseline after fixing gaps: node tests/i18n-literals.mjs --write-baseline
const root = new URL('../src/', import.meta.url);
const baselineUrl = new URL('./i18n-literals-baseline.json', import.meta.url);

const map = JSON.parse(await readFile(new URL('lib/language-map.json', root), 'utf8'));
const i18n = await readFile(new URL('lib/i18n.ts', root), 'utf8');
// A pair may span lines once the formatter wraps it: ['vi',\n 'en'] or ['vi', 'en',].
const patterns = [
  ...i18n.matchAll(/^\s*\[\s*'((?:[^'\\]|\\.)*)',\s*'((?:[^'\\]|\\.)*)',?\s*\]/gm),
].map((m) => m[1]);
const fragments = patterns.flatMap((p) =>
  p
    .split(/\{[^}]*\}/)
    .map((x) => x.trim())
    .filter(Boolean),
);
// Each pattern fragment with the slots beside it. A piece joined to a value with + or ${} must meet a slot on that
// side, because the screen shows the whole sentence ("Đã xóa hóa chất 3"), and a map key matches whole text only.
const slotted = patterns.flatMap((p) => {
  const parts = p.split(/(\{[^}]*\})/);
  return parts
    .map((text, i) => ({ text: text.trim(), before: i > 0, after: i < parts.length - 1 }))
    .filter((f) => f.text);
});
const joinCovered = (piece, left, right) =>
  slotted.some(
    (f) =>
      (!left || f.before) &&
      (!right || f.after) &&
      (left && right
        ? f.text.includes(piece)
        : left
          ? f.text.startsWith(piece)
          : right
            ? f.text.endsWith(piece)
            : true),
  );
const known = [...Object.keys(map), ...patterns, ...fragments];

// Text that stays Vietnamese on purpose. Keep this list short and say why.
const INTENTIONAL = [
  'lib/auth-language.ts: Chuyển sang tiếng Việt', // the switch button names the language it switches to
  // The Excel export is a Vietnamese-only document: its other cells are Vietnamese too.
  'workspace/export/xlsx-steps.ts:',
  'workspace/export/zip-xlsx.ts:', // chart workbook: same Vietnamese-only export, built outside the screen
];

// Pieces that are only part of a text node on screen; the whole sentence has its own entry or pattern.
const COMPOSED = new Set([
  'shell/app-shell.ts: Tín', // placeholder, replaced by the signed-in user's name
  'workspace/calc/calc-panels.ts: Không nhận ra nguyên tố', // quoted element name follows
  'workspace/calc/calc-panels.ts: Không đọc được công thức (nguyên tố',
  'workspace/core/feedback.ts: Đã', // joined into "Đã hoàn tác: …"
  'workspace/core/feedback.ts: Không thể',
  'workspace/core/feedback.ts: hoàn tác',
  'workspace/core/feedback.ts: làm lại',
  'workspace/project/flows.ts: Di chuyển', // Vietnamese branch of an `en ? [...] : [...]` list
  'workspace/project/project.ts: Quy trình này chưa có mẫu. Bấm', // the scan splits at the quotes inside
  'workspace/project/project.ts: để bắt đầu.',
  'workspace/project/task-ui.ts: chưa ai', // shown as "cho chưa ai"
]);

const walk = async (dir) =>
  (
    await Promise.all(
      (await readdir(new URL(dir, root), { withFileTypes: true })).map((f) =>
        f.isDirectory() ? walk(`${dir}${f.name}/`) : [`${dir}${f.name}`],
      ),
    )
  ).flat();

export async function findGaps() {
  const gaps = new Set();
  for (const file of (await walk('')).filter((f) => f.endsWith('.ts') && f !== 'lib/i18n.ts')) {
    // i18n.ts holds the patterns themselves
    const source = expandButtonCalls(await readFile(new URL(file, root), 'utf8'))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      // `en ? 'English' : 'Vietnamese'` is a screen that picks its own language (flowchart editor): already translated.
      .replace(/\ben\s*\?\s*'(?:[^'\\\n]|\\.)*'\s*:\s*'(?:[^'\\\n]|\\.)*'/g, '')
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n');
    for (const m of source.matchAll(
      /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g,
    )) {
      const literal = m[1] ?? m[2] ?? m[3];
      // Is the literal glued to a value? `+=` builds HTML and is not a join.
      // A join to an icon (`ico(...)`, `icon(...)`, `arrow`) is a join to an element, not to text.
      const before = source.slice(Math.max(0, m.index - 60), m.index);
      const after = source.slice(m.index + m[0].length, m.index + m[0].length + 60);
      const joinedBefore =
        /\+\s*$/.test(before) && !/(?:\b(?:ico|icon)\([^()]*\)|\barrow)\s*\+\s*$/.test(before);
      // `+(cond?' <small>…':'')` adds an element after the text, not more text, so the text node ends here.
      const joinedAfter =
        /^\s*\+(?!=)/.test(after) &&
        !/^\s*\+\s*(?:(?:ico|icon)\(|arrow\b)/.test(after) &&
        !/^\s*\+\s*\((?:[^'"`?]|'[^'\n]*')*\?\s*'\s*</.test(after);
      // Split on tags and attribute quotes (they end a text node) and on ${} (a join inside a template).
      const parts = literal.split(/(<[^>]*>|<[^>]*$|="|"|\$\{[^}]*\})/);
      // A literal that opens with the end of a tag ('>Tất cả') starts a new text node: nothing is joined on its left.
      const tagEnd = /^[^<]*>/.test(parts[0]);
      if (tagEnd) parts[0] = parts[0].replace(/^[^<]*>/, '');
      const iconSlot = (part) => /^\$\{\s*(?:ico|icon)\(/.test(part);
      for (let i = 0; i < parts.length; i += 2) {
        const piece = parts[i].replace(/^[<>\s]+|[<>\s]+$/g, '');
        if (!piece || !isVietnamese(piece)) continue;
        const left =
          i === 0
            ? joinedBefore && !tagEnd
            : parts[i - 1].startsWith('${') && !iconSlot(parts[i - 1]);
        const right =
          i === parts.length - 1
            ? joinedAfter
            : parts[i + 1].startsWith('${') && !iconSlot(parts[i + 1]);
        const gap = `${file}: ${piece}${left || right ? '  [joined: needs a pattern with a slot]' : ''}`;
        // Text on its own must be a whole key. A substring hit hid real gaps: "Danh sách" sits inside longer entries,
        // and "Giao bước" inside a pattern that never matches it, so the screen showed "Giao steps".
        const covered =
          left || right
            ? joinCovered(piece, left, right)
            : piece in map ||
              slotted.some((f) => f.text === piece) ||
              COMPOSED.has(`${file}: ${piece}`);
        if (!covered && !INTENTIONAL.some((i) => gap.startsWith(i))) gaps.add(gap);
      }
    }
  }
  return [...gaps].sort();
}

if (process.argv.includes('--write-baseline')) {
  const gaps = await findGaps();
  await writeFile(baselineUrl, JSON.stringify(gaps, null, 2) + '\n');
  console.log(`Baseline written: ${gaps.length} known gaps.`);
} else {
  test('no new Vietnamese literal without an English entry', async () => {
    const baseline = new Set(JSON.parse(await readFile(baselineUrl, 'utf8')));
    const added = (await findGaps()).filter((g) => !baseline.has(g));
    assert.deepEqual(
      added,
      [],
      'Add each text to language-map.json (or a pattern in i18n.ts). Then run the test again.',
    );
  });
}
