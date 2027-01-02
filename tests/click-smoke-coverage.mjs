// Click smoke coverage. Static: reads source, needs no browser.
// tests/click-smoke.js is run by hand in a browser, so nothing tells when a new action escapes it.
// This test does:
// 1. Every action registered in src/workspace/events/actions/ is clicked by click-smoke.js
//    (act('x'), eff(group, 'x') or a [data-act="x"] selector), or is listed in KNOWN with a reason.
// 2. KNOWN holds no stale entry: an action that is no longer registered, or that the smoke now clicks, fails.
// 3. Every action the smoke clicks still exists somewhere in src/ (a renamed action leaves a dead step).
// A new action fails here: add a step to click-smoke.js, or add it to KNOWN with the reason it cannot be clicked.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

const LEAVES = 'ends the session or leaves the page, so the rest of the run would stop';
const PICKER = 'opens the system file picker; a script cannot choose a file';
const NEEDS_FILE = 'needs a file attached first, which the file picker row above prevents';
const VIA_MENU = 'clicked through its menu row (menuItem in click-smoke.js), not by name';
const NO_SCREEN = 'its button is drawn only on the Flows tab, which ptab() in core/route.ts does not open; cover it when that tab can open';
const FLAG_OFF = 'drawn only when TABLE_LAYOUT is on, which is off by default; checked by hand with the flag on';

const KNOWN = {
  logout: LEAVES,
  settings: LEAVES,
  profile: LEAVES,
  addImg: PICKER,
  impFile: PICKER,
  procFile: PICKER,
  rmImg: NEEDS_FILE,
  view: NEEDS_FILE,
  rmProcFile: NEEDS_FILE,
  impApply: NEEDS_FILE,
  copyCode: VIA_MENU,
  delSample: VIA_MENU,
  procRmSrc: NEEDS_FILE,
  flowNew: NO_SCREEN,
  flowPick: NO_SCREEN,
  flowDel: NO_SCREEN,
  createRoot: 'Runs only after another place is chosen, which loads another page (specs/project-create-place P7)',
  tlayOpen: FLAG_OFF,
  tlayDone: FLAG_OFF,
  tlayCancel: FLAG_OFF,
  tlayUndo: FLAG_OFF,
  tlayRedo: FLAG_OFF,
  tlaySel: FLAG_OFF,
  tlayMove: FLAG_OFF,
  tlayHide: FLAG_OFF,
  tlayShow: FLAG_OFF,
  tlayReset: FLAG_OFF,
  tlayClear: FLAG_OFF,
};

async function sources(dir) {
  const out = [];
  for (const e of await readdir(new URL(dir, root), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...(await sources(dir + e.name + '/')));
    else if (e.name.endsWith('.ts')) out.push(dir + e.name);
  }
  return out;
}

/** Names passed to register('x', ...) or register(['x', 'y'], ...). */
async function registered() {
  const names = new Set();
  for (const file of await sources('src/workspace/events/actions/')) {
    for (const m of (await read(file)).matchAll(/register\(\s*(\[[^\]]*\]|'[^']+')/g)) {
      for (const n of m[1].matchAll(/'([A-Za-z0-9_]+)'/g)) names.add(n[1]);
    }
  }
  return names;
}

/** Names the smoke clicks: act('x'), eff(group, 'x'), [data-act="x"], el.dataset.act = 'x'. */
async function clicked() {
  const smoke = await read('tests/click-smoke.js');
  const names = new Set();
  for (const m of smoke.matchAll(/\bact\(\s*'([A-Za-z0-9_]+)'/g)) names.add(m[1]);
  for (const m of smoke.matchAll(/\beff\(\s*'[^']*',\s*'([A-Za-z0-9_]+)'/g)) names.add(m[1]);
  for (const m of smoke.matchAll(/data-act="([A-Za-z0-9_]+)"/g)) names.add(m[1]);
  for (const m of smoke.matchAll(/dataset\.act\s*=\s*'([A-Za-z0-9_]+)'/g)) names.add(m[1]);
  return names;
}

test('every registered action is clicked by click-smoke.js or listed in KNOWN', async () => {
  const reg = await registered();
  const hit = await clicked();
  assert.ok(reg.size > 50, `parsed only ${reg.size} registered actions; the register() pattern may have changed`);
  const missing = [...reg].filter((a) => !hit.has(a) && !(a in KNOWN)).sort();
  assert.deepEqual(missing, [], 'New actions escape the click smoke. Add a step to tests/click-smoke.js, or list each in KNOWN with a reason.');
});

test('KNOWN has no stale entry', async () => {
  const reg = await registered();
  const hit = await clicked();
  const gone = Object.keys(KNOWN).filter((a) => !reg.has(a));
  const nowClicked = Object.keys(KNOWN).filter((a) => hit.has(a));
  assert.deepEqual({ gone, nowClicked }, { gone: [], nowClicked: [] }, 'Delete these entries from KNOWN.');
});

test('every action the smoke clicks still exists in src/', async () => {
  let all = '';
  for (const file of await sources('src/')) all += await read(file);
  const dead = [...(await clicked())].filter((a) => !all.includes(`'${a}'`) && !all.includes(`"${a}"`)).sort();
  assert.deepEqual(dead, [], 'click-smoke.js clicks actions that no longer exist. Rename or remove those steps.');
});
