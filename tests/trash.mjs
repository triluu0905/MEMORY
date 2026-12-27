import assert from 'node:assert/strict';
import test from 'node:test';
import { moveToTrash, restoreEntry, removeEntry, purgeExpired, expired, daysLeft, fileIds, allTrash, TRASH_MAX } from '../dist-server/src/lib/trash.js';

const DAY = 86_400_000;
const actor = { id: 'u1', name: 'An' };
const blank = (absent) => ({ id: 'blank', note: '', ...(absent ? { skip: true } : {}) });
const mk = () => ({
  id: 'p1', trash: [],
  samples: [
    { id: 's1', code: 'A1', processId: 'pr1', steps: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    { id: 's2', code: 'A2', processId: 'pr1', steps: [{ id: 'd' }, { id: 'e' }, { id: 'f' }] },
  ],
  processes: [{ id: 'pr1', name: 'Quy trình', steps: [{ id: 'x1', title: 'B1' }, { id: 'x2', title: 'B2' }, { id: 'x3', title: 'B3' }] }],
  flows: [{ id: 'f1', name: 'Sơ đồ' }],
  children: [],
});

test('T-unit sample moves out and restores at same position', () => {
  const p = mk();
  assert.ok(moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 1000, 't1').ok);
  assert.deepEqual(p.samples.map(s => s.id), ['s2']);
  assert.equal(p.trash.length, 1);
  const r = restoreEntry(p, 't1', { blankStep: blank, usedCodes: new Set(['A2']) });
  assert.ok(r.ok);
  assert.deepEqual(p.samples.map(s => s.id), ['s1', 's2']);
  assert.equal(p.trash.length, 0);
});

test('missing item and full trash change nothing', () => {
  const p = mk();
  assert.deepEqual(moveToTrash(p, { kind: 'sample', id: 'zz' }, actor, 1, 't'), { ok: false, reason: 'missing' });
  p.trash = Array.from({ length: TRASH_MAX }, (_, i) => ({ id: 'e' + i, deletedAt: 1 }));
  assert.deepEqual(moveToTrash(p, { kind: 'flow', id: 'f1' }, actor, 1, 't'), { ok: false, reason: 'full' });
  assert.equal(p.flows.length, 1);
});

test('sample restore blocked: code taken, procedure gone, archived, steps mismatch', () => {
  const p = mk();
  moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 1, 't1');
  assert.equal(restoreEntry(p, 't1', { blankStep: blank, usedCodes: new Set(['A1']) }).reason, 'code-taken');
  assert.equal(restoreEntry(p, 't1', { blankStep: blank, archived: true }).reason, 'archived');
  const ok = restoreEntry(p, 't1', { blankStep: blank, usedCodes: new Set(['A1']), newCode: 'A9' });
  assert.ok(ok.ok); assert.equal(p.samples[0].code, 'A9');
  const q = mk();
  moveToTrash(q, { kind: 'sample', id: 's1' }, actor, 1, 't1');
  q.processes[0].steps.pop();
  assert.equal(restoreEntry(q, 't1', { blankStep: blank }).reason, 'steps-mismatch');
  q.processes.length = 0;
  assert.equal(restoreEntry(q, 't1', { blankStep: blank }).reason, 'procedure-missing');
});

test('sample restore pads missing steps with blank steps', () => {
  const p = mk();
  moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 1, 't1');
  p.processes[0].steps.push({ id: 'x4' });
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.equal(p.samples[0].steps.length, 4);
  assert.equal(p.samples[0].steps[3].skip, true, 'a step added after the deletion is not one the sample was at (D-62)');
});

test('sample restore: a sample with no step gets its first step present', () => {
  const p = mk();
  p.samples[0].steps = [];
  moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 1, 't1');
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.deepEqual(p.samples[0].steps.map(s => !!s.skip), [false, true, true]);
});

test('procedure step delete and restore keep each sample trial step', () => {
  const p = mk();
  assert.ok(moveToTrash(p, { kind: 'pstep', id: 'x2', procId: 'pr1' }, actor, 1, 't1').ok);
  assert.deepEqual(p.processes[0].steps.map(s => s.id), ['x1', 'x3']);
  assert.deepEqual(p.samples[0].steps.map(s => s.id), ['a', 'c']);
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.deepEqual(p.processes[0].steps.map(s => s.id), ['x1', 'x2', 'x3']);
  assert.deepEqual(p.samples[0].steps.map(s => s.id), ['a', 'b', 'c']);
  assert.deepEqual(p.samples[1].steps.map(s => s.id), ['d', 'e', 'f']);
});

test('procedure step restore brings back its fields and every value (step-fields F10)', () => {
  const p = mk();
  p.processes[0].steps[1].fields = [{ id: 'fa', name: 'Điện áp', unit: 'V' }, { id: 'fb', name: 'pH đầu', unit: '', hidden: true }];
  p.samples[0].steps[1].values = { fa: { v: '12' }, fb: { v: '0' } };
  const before = structuredClone([p.processes, p.samples]);
  assert.ok(moveToTrash(p, { kind: 'pstep', id: 'x2', procId: 'pr1' }, actor, 1, 't1').ok);
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.deepEqual([p.processes, p.samples], before);
});

test('procedure step restore: new sample gets blank step, procedure gone is blocked', () => {
  const p = mk();
  moveToTrash(p, { kind: 'pstep', id: 'x2', procId: 'pr1' }, actor, 1, 't1');
  p.samples.push({ id: 's3', processId: 'pr1', steps: [{ id: 'g' }, { id: 'h' }] });
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.equal(p.samples[2].steps.length, 3);
  assert.equal(p.samples[2].steps[1].skip, true, 'a sample made after the deletion was never at the restored step (D-62)');
  assert.equal(p.samples[0].steps[1].skip, undefined, 'a sample that had the step gets its own data back');
  const q = mk();
  moveToTrash(q, { kind: 'pstep', id: 'x2', procId: 'pr1' }, actor, 1, 't1');
  q.processes.length = 0;
  assert.equal(restoreEntry(q, 't1', { blankStep: blank }).reason, 'procedure-missing');
});

test('procedure and flow restore; duplicate id is refused', () => {
  const p = mk();
  moveToTrash(p, { kind: 'procedure', id: 'pr1' }, actor, 1, 't1');
  moveToTrash(p, { kind: 'flow', id: 'f1' }, actor, 1, 't2');
  assert.ok(restoreEntry(p, 't1', { blankStep: blank }).ok);
  assert.ok(restoreEntry(p, 't2', { blankStep: blank }).ok);
  p.trash.push({ id: 'dup', kind: 'flow', at: { index: 0 }, item: { id: 'f1' }, deletedAt: 1 });
  assert.equal(restoreEntry(p, 'dup', { blankStep: blank }).reason, 'exists');
});

test('30-day expiry uses the given time; future deletion time never expires; no time purges nothing', () => {
  const p = mk();
  moveToTrash(p, { kind: 'flow', id: 'f1' }, actor, 0, 't1');
  const e = p.trash[0];
  assert.equal(expired(e, 29 * DAY), false);
  assert.equal(expired(e, 30 * DAY), true);
  assert.equal(daysLeft(e, 29 * DAY + 1), 1);
  assert.equal(expired({ ...e, deletedAt: 10 * DAY }, 0), false);
  assert.deepEqual(purgeExpired(p, null), []);
  assert.equal(p.trash.length, 1);
  assert.equal(purgeExpired(p, 31 * DAY).length, 1);
  assert.equal(p.trash.length, 0);
});

test('purge removes at most the batch size, oldest first', () => {
  const p = mk();
  p.trash = Array.from({ length: 5 }, (_, i) => ({ id: 'e' + i, deletedAt: i }));
  const gone = purgeExpired(p, 100 * DAY, 2);
  assert.deepEqual(gone.map(e => e.id), ['e0', 'e1']);
  assert.equal(p.trash.length, 3);
});

test('removeEntry, fileIds and allTrash', () => {
  const p = mk();
  p.processes[0].procFile = { id: 'file1' };
  p.samples[0].steps[0].images = [{ id: 'img1' }];
  moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 5, 't1');
  moveToTrash(p, { kind: 'procedure', id: 'pr1' }, actor, 9, 't2');
  assert.deepEqual(fileIds(p.trash[0]), ['img1']);
  assert.ok(fileIds(p.trash[1]).includes('file1'));
  const root = { id: 'r', trash: [], children: [p] };
  assert.deepEqual(allTrash([root]).map(r => r.entry.id), ['t2', 't1']);
  assert.deepEqual(allTrash([root], x => x.id !== 'p1'), []);
  assert.equal(removeEntry(p, 't1').id, 't1');
  assert.equal(removeEntry(p, 'nope'), null);
});

import { validateWorkspace, trashProblem } from '../dist-server/server/workspace-validate.js';

test('validateTrash accepts a real entry and refuses malformed ones', () => {
  const p = mk();
  moveToTrash(p, { kind: 'sample', id: 's1' }, actor, 5, 't1');
  assert.equal(trashProblem(p.trash), null);
  assert.equal(trashProblem(undefined), null);
  const bad = (patch) => trashProblem([{ ...p.trash[0], ...patch }]);
  assert.ok(bad({ kind: 'chart' }));
  assert.ok(bad({ id: '<b>' }));
  assert.ok(bad({ deletedAt: 'x' }));
  assert.ok(bad({ at: { index: -1 } }));
  assert.ok(bad({ item: null }));
  assert.ok(trashProblem('nope'));
  assert.ok(trashProblem([p.trash[0], p.trash[0]]));
  assert.ok(trashProblem(Array.from({ length: TRASH_MAX + 1 }, (_, i) => ({ ...p.trash[0], id: 'e' + i }))));
});

test('validateWorkspace checks trash of nested projects', () => {
  const p = mk();
  moveToTrash(p, { kind: 'flow', id: 'f1' }, actor, 5, 't1');
  assert.equal(validateWorkspace({ projects: [{ id: 'r', children: [p] }] }).ok, true);
  p.trash[0].kind = 'zzz';
  assert.equal(validateWorkspace({ projects: [{ id: 'r', children: [p] }] }).ok, false);
});

test('T14 a trash change alone is not reported as a details change', async () => {
  const { changedParts } = await import('../dist-server/server/project-changes.js');
  const before = { id: 'p1', name: 'A', samples: [{ id: 's1', code: 'A1' }], trash: [] };
  const after = { id: 'p1', name: 'A', samples: [], trash: [{ id: 't1', kind: 'sample', item: { id: 's1' } }] };
  assert.equal(changedParts(before, after).includes('details'), false);
  assert.equal(changedParts(before, after).includes('samples'), true);
});
