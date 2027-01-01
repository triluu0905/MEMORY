// Trial progress (D-63): one function counts trials; screens never count `done` or read `skip` themselves.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { isPresent, latestOpenSample, nextOpenStep, trialProgress } from '../dist-server/src/lib/trial-progress.js';

const T = (done, skip) => Object.assign({ done: done ? 1 : 0 }, skip ? { skip: true } : {});
// Screenshot case 2026-12-20: three steps of 2 samples shown, a second procedure holds 4 more trials.
const shown = [
  { processId: 'a', steps: [T(0), T(1, true), T(0, true)] },
  { processId: 'a', steps: [T(0), T(1, true), T(0, true)] },
  { processId: 'a', steps: [T(0, true), T(1), T(0, true)] },
  { processId: 'a', steps: [T(0, true), T(1), T(0, true)] },
  { processId: 'a', steps: [T(0, true), T(0, true), T(0)] },
  { processId: 'a', steps: [T(0, true), T(0, true), T(0)] },
];
const other = [{ processId: 'b', steps: [T(0), T(0)] }, { processId: 'b', steps: [T(0), T(0)] }];

test('the open sample recorded last is picked', () => {
  const s = (id, ...steps) => ({ id, steps });
  const old = s('old', { upd: 10 }), fresh = s('fresh', { upd: 20 });
  const finished = s('finished', { done: 1, upd: 99 });
  assert.equal(latestOpenSample([old, fresh, finished]).sample.id, 'fresh');
  // A done mark is a record too; a trial the sample is not at is not.
  const ticked = s('ticked', { done: 2e12 }, { done: 0 });
  assert.equal(latestOpenSample([fresh, ticked]).sample.id, 'ticked');
  assert.equal(latestOpenSample([fresh, s('skip', { skip: true, upd: 50 }, {})]).sample.id, 'fresh');
  assert.equal(latestOpenSample([s('a', {}), s('b', {})]).sample.id, 'a');
  assert.equal(latestOpenSample([finished]), null);
});

test('absent trials are not counted', () => {
  assert.deepEqual(trialProgress(shown), { done: 2, total: 6 });
  assert.equal(isPresent(T(0, true)), false);
  assert.equal(isPresent(undefined), false);
});
test('the total for one procedure equals the sum of its steps', () => {
  const all = [...shown, ...other];
  const sum = [0, 1, 2].map(step => trialProgress(all, { processId: 'a', step }));
  assert.deepEqual(sum.map(x => `${x.done}/${x.total}`), ['0/2', '2/2', '0/2']);
  assert.deepEqual(trialProgress(all, { processId: 'a' }), { done: 2, total: 6 });
  assert.deepEqual(trialProgress(all), { done: 2, total: 10 }, 'project scope still counts every procedure');
});
test('next open step skips steps the sample is not at', () => {
  assert.equal(nextOpenStep({ steps: [T(0, true), T(1), T(0)] }), 2);
  assert.equal(nextOpenStep({ steps: [T(1), T(0, true)] }), -1);
});

// Static guard: a screen that counts by itself is how the toolbar drifted from the step headers.
const SKIP_READ = /\.skip\b(?!\s*=(?!=))/;
const DONE_COUNT = [/\.done\)\s*\w+\+\+/, /filter\(\s*function\s*\(\w+\)\s*\{\s*return[^}]*\.done[^}]*\}\s*\)\s*\.length/, /filter\(\([^)]*\)\s*=>[^)]*\.done[^)]*\)\s*\.length/];
const ALLOWED = new Set(['src/lib/trial-progress.ts', 'src/lib/paste-grid.ts']);
function offences(text) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/delete\s+[\w.[\]]+\.skip/g, '');
    if (SKIP_READ.test(code)) out.push(`${i + 1}: reads .skip, use isPresent`);
    if (DONE_COUNT.some(r => r.test(code))) out.push(`${i + 1}: counts .done, use trialProgress`);
  });
  return out;
}
async function tsFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await tsFiles(p));
    else if (p.endsWith('.ts')) out.push(p);
  }
  return out;
}
test('guard catches the old inline counts (self-test)', () => {
  assert.equal(offences("p.samples.forEach(function(x){x.steps.forEach(function(st){if(st.skip)return;tot++;if(st.done)dn++})});").length, 2);
  assert.equal(offences("gdone=here.filter(function(s){return s.steps[gi].done}).length").length, 1);
  assert.equal(offences("const n = list.filter((t) => t.done).length;").length, 1);
  assert.equal(offences("f.st.skip = true; delete ns.steps[0].skip; if (a.skip === b) x();").length, 1);
});
test('no screen counts trials or reads skip by itself', async () => {
  const bad = [];
  for (const f of await tsFiles('src')) {
    if (ALLOWED.has(f)) continue;
    for (const o of offences(await readFile(f, 'utf8'))) bad.push(`${f}:${o}`);
  }
  assert.deepEqual(bad, []);
});
