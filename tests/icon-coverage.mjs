// Icon coverage (M16 in Memory UI Checks). Static: reads source, needs no browser.
// 1. Every icon id the source names exists in the sprite (a wrong id renders a blank gap).
// 2. Every action row of a context menu carries an icon, so rows line up and none looks missing.
// 3. Every text button with class "btn" shows an icon, unless its action is listed in TEXT_ONLY with a reason.
// The list fails both ways: a new text-only button fails, and an entry no longer found fails (delete it).
import { expandButtonCalls } from './helpers/button-calls.mjs';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = async (path) => expandButtonCalls(await readFile(new URL(path, root), 'utf8'));

async function sources(dir = 'src/') {
  const out = [];
  for (const e of await readdir(new URL(dir, root), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...(await sources(dir + e.name + '/')));
    else if (e.name.endsWith('.ts')) out.push(dir + e.name);
  }
  return out;
}

// Key: "file|action attribute". Rules from Interface text and icon rules: dialog footer actions,
// segmented filters, and actions with no familiar icon keep text only.
const DIALOG = 'dialog footer action keeps text (icon rules, rule 2)';
const FILTER = 'segmented filter, the pressed state carries the meaning';
const NO_ICON = 'no familiar icon for this action';
const TEXT_ONLY = {
  'src/ui/inline-edit.ts|data-ie="cancel"': DIALOG,
  'src/ui/inline-edit.ts|data-ie="save"': DIALOG,
  'src/access/project-access-pure.ts|data-pa="open"': NO_ICON,
  'src/access/project-access-pure.ts|data-pa="follow"': NO_ICON,
  'src/access/project-access-pure.ts|data-pa="ask"': NO_ICON,
  'src/access/project-access-pure.ts|data-pa="addeditor"': DIALOG,
  'src/access/project-access-pure.ts|data-act="close"': DIALOG,
  'src/access/project-access-pure.ts|data-pa="approve"': DIALOG,
  'src/access/project-access-pure.ts|data-pa="reject"': DIALOG,
  'src/access/project-access-ui.ts|data-pa="grant"': NO_ICON,
  'src/workspace/analysis/analysis-dialog.ts|data-act="close"': DIALOG,
  'src/workspace/analysis/analysis-dialog.ts|data-an="create"': DIALOG,
  'src/workspace/analysis/analysis-view.ts|data-an="back"': DIALOG,
  'src/workspace/dialogs/step-fields.ts|data-sf="done"': DIALOG,
  'src/workspace/dialogs/step-fields.ts|data-sf="show"': NO_ICON,
  'src/workspace/shell/menu.ts|data-act="archOpen"': NO_ICON,
  'src/workspace/shell/menu.ts|data-gosample': 'ends with an arrow glyph already',
  'src/workspace/shell/menu.ts|data-goP': 'ends with an arrow glyph already',
  'src/workspace/trash/trash-view.ts|data-act="trashKind"': FILTER,
  'src/workspace/project/output.ts|data-act="pinOff"': DIALOG,
  'src/workspace/project/output.ts|data-act="close"': DIALOG,
  'src/workspace/project/cells.ts|type="button" class="cmu sm-btn" aria-la':
    'unit picker, shows the chosen unit',
  'src/workspace/project/process-view.ts|data-act="pstepDelOk"': DIALOG,
  'src/workspace/project/process-view.ts|data-act="pstepDelNo"': DIALOG,
  'src/workspace/project/overview.ts|data-act="ovReset"': DIALOG,
  'src/workspace/project/flows.ts|data-act="flowFromSteps"': NO_ICON,
  'src/workspace/project/flows.ts|data-act="flowToSteps"': NO_ICON,
  'src/workspace/samples/paste-grid-ui.ts|data-pgcancel': DIALOG,
  'src/workspace/samples/paste-grid-ui.ts|data-pgapply': DIALOG,
  'src/workspace/project/task-ui.ts|data-act="close"': DIALOG,
  'src/workspace/project/task-ui.ts|data-act="taskSave"': DIALOG,
  'src/workspace/project/task-ui.ts|data-act="taskMine"': FILTER,
  'src/workspace/dialogs/import-doc.ts|data-act="impParse"': DIALOG,
  'src/workspace/dialogs/import-doc.ts|data-act="impBack"': DIALOG,
  'src/workspace/dialogs/import-doc.ts|data-act="impApply"': DIALOG,
  'src/workspace/dialogs/dialogs.ts|data-act="clearCond"': DIALOG,
  'src/workspace/dialogs/dialogs.ts|data-act="close"': DIALOG,
  'src/workspace/dialogs/results.ts|data-act="close"': DIALOG,
  'src/workspace/dialogs/results.ts|data-act="applyY"': NO_ICON,
  'src/workspace/dialogs/results.ts|data-act="clearRes"': DIALOG,
  'src/workspace/events/actions/process.ts|data-act="stColorSet"':
    'option inside the color popup, next to swatches',
  'src/workspace/events/actions/chart.ts|data-act="close"': DIALOG,
  'src/workspace/events/actions/chart.ts|data-act="confirmDelChart"': DIALOG,
  'src/workspace/events/actions/tree.ts|data-act="close"': DIALOG,
  'src/workspace/events/actions/tree.ts|data-act="confirmDel"': DIALOG,
  'src/workspace/analysis/analysis-dialog.ts|data-an="open"':
    'list row that names a result, not an action',
  'src/workspace/project/table-layout-bar.ts|data-act="${act}"':
    'the caller passes the label with its icon or arrow glyph',
};

const HAS_ICON = /<svg|\bico\(|\bicon\(|#i-/;

test('every icon id named in source exists in the sprite', async () => {
  const sprite = await read('src/shell/icons.ts');
  const ids = new Set([...sprite.matchAll(/<symbol id="i-([\w-]+)"/g)].map((m) => m[1]));
  const missing = [];
  for (const f of await sources()) {
    if (f === 'src/shell/icons.ts') continue;
    const s = await read(f);
    const used = [
      ...[...s.matchAll(/#i-([\w-]+)/g)].map((m) => m[1]),
      ...[...s.matchAll(/icon\s*:\s*['"]i-([\w-]+)['"]/g)].map((m) => m[1]),
      ...[...s.matchAll(/\b(?:ico|icon|iconSvg)\(\s*['"]([\w-]+)['"]\s*\)/g)].map((m) => m[1]),
    ];
    for (const id of used) if (!ids.has(id)) missing.push(`${f}: i-${id}`);
  }
  assert.deepEqual([...new Set(missing)], [], 'icon id not in src/shell/icons.ts');
});

test('every context menu action row has an icon', async () => {
  const bad = [];
  for (const f of await sources()) {
    if (f.startsWith('src/ui/')) continue;
    const s = await read(f);
    for (const m of s.matchAll(/\{\s*label\b[^{}]*\}/g)) {
      const o = m[0];
      if (!/\bact\s*:/.test(o)) continue; // not a menu row (toast action, menu options)
      if (/\b(checked|keepOpen|primary|heading)\s*:/.test(o)) continue; // checkbox rows and the filled apply row
      if (!/\bicon\b/.test(o)) bad.push(`${f}: ${o.slice(0, 80)}`);
    }
  }
  assert.deepEqual(
    bad,
    [],
    "menu row without icon: add icon:'i-...' (draw it in src/shell/icons.ts if missing)",
  );
});

// Account pages have text-only form buttons by design of those screens: they had no "btn" class before
// src/ui/button.ts and were never covered here. Drop a file from this list when its buttons get icons.
const ACCOUNT_PAGES =
  /^src\/(access\/members|chemicals\/business-(catalog|chemicals)|pages\/(admin|business|create-business|settings-page)|shell\/background-panel)\.ts$/;

test('text buttons show an icon or are listed as text-only', async () => {
  const found = new Set();
  const bad = [];
  for (const f of await sources()) {
    if (ACCOUNT_PAGES.test(f)) continue;
    const s = await read(f);
    for (const m of s.matchAll(/<button\b([^>]*)>([\s\S]{0,400}?)<\/button>/g)) {
      const [, attrs, body] = m;
      if (!/class=\\?["'][^"']*\bbtn\b/.test(attrs) && !/class=\\?["']btn\b/.test(attrs)) continue;
      if (HAS_ICON.test(body) || !body.trim()) continue;
      const act = attrs.match(/data-[\w-]+(?:="[^"']*")?/);
      const key = `${f}|${act ? act[0] : attrs.trim().slice(0, 40)}`;
      found.add(key);
      if (!(key in TEXT_ONLY)) bad.push(`${key} -> ${body.slice(0, 40)}`);
    }
  }
  assert.deepEqual(
    bad,
    [],
    'button without icon: add <svg class="i"><use href="#i-..."/></svg>, or list it in TEXT_ONLY with a reason',
  );
  const stale = Object.keys(TEXT_ONLY).filter((k) => !found.has(k));
  assert.deepEqual(stale, [], 'TEXT_ONLY entry no longer matches a text-only button: delete it');
});
