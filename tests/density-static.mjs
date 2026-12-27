import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';

// Keeps the density check (M14, npm run check:density) honest without a server: the runner needs a live app,
// so these parts are checked on every unit run instead, where nobody has to remember them.
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const RULES = ['D1', 'D2', 'D3', 'D4'];

test('the density fixture is still a valid workspace project', () => {
  const project = JSON.parse(read('tests/fixtures/density-project.json'));
  assert.deepEqual(validateWorkspace({ projects: [project], charts: [] }), { ok: true },
    'the data model changed: update tests/fixtures/density-project.json, or the density check cannot load its project');
  assert.ok(project.samples.length >= 2 && project.samples.every((s) => s.steps.length >= 2), 'the fixture needs several samples with several steps (M9)');
});

test('the audit script is one function and names every rule', () => {
  const src = read('tests/density-audit.js').replace(/^\/\*[\s\S]*?\*\/\s*/, '').trim();
  assert.equal(typeof new Function(`return (${src})`)(), 'function', 'tests/density-audit.js must stay a single arrow function');
  const head = read('tests/density-audit.js').split('*/')[0];
  for (const r of RULES) assert.match(head, new RegExp(`\\b${r}\\b`), `${r} missing from the audit header`);
});

test('every debt line has a reason, and both widths have a button budget', () => {
  const budget = JSON.parse(read('tests/density-budget.json'));
  for (const d of budget.debt) {
    assert.ok(RULES.includes(d.rule) && d.where && d.why?.length > 10, `debt line needs rule, where and a reason: ${JSON.stringify(d)}`);
  }
  for (const w of ['desktop', 'phone']) {
    for (const region of ['toolbar', 'groupRow', 'sampleRow', 'addRow', 'screen']) {
      assert.equal(typeof budget.counts[w]?.[region], 'number', `no budget for ${w}.${region}: run npm run check:density -- --update`);
    }
  }
});

// The note lives in the vault around this repo, not in the repo, so a plain checkout (CI) has no copy.
const uiChecks = new URL('../Memory UI Checks.md', root);
const noNote = !existsSync(uiChecks) && 'Memory UI Checks.md is outside this repo';

test('M14 in Memory UI Checks describes the same rules as the code', { skip: noNote }, () => {
  const m14 = read(uiChecks).split('\n').find((l) => l.startsWith('| M14 |'));
  assert.ok(m14, 'M14 row missing from Memory UI Checks.md');
  for (const r of RULES) assert.match(m14, new RegExp(`\\(${r}\\)`), `${r} missing from M14`);
  assert.match(m14, /check:density/);
});
