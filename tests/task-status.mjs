import assert from 'node:assert/strict';
import test from 'node:test';
import { assigneesOf, dropsStepAssignees, namesLabel, sharedAssignees, taskStatus, todayLocal } from '../dist-server/src/lib/task-status.js';
import { ownerChangeProblem, taskFieldsChanged } from '../dist-server/server/step-owners.js';
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';

const sample = (processId, done) => ({ processId, steps: [{ done }] });
const st = (samples, due = null, today = '2026-12-11') => taskStatus(samples, 'p', 0, due, today);

test('AC-01 no samples: chua 0/0, never done', () => {
  const s = st([]);
  assert.deepEqual([s.x, s.y, s.state], [0, 0, 'chua']);
});
test('AC-02 chua, dang, xong', () => {
  const six = n => Array.from({ length: 6 }, (_, i) => sample('p', i < n));
  assert.equal(st(six(0)).state, 'chua');
  assert.equal(st(six(3)).state, 'dang');
  assert.equal(st(six(6)).state, 'xong');
});
test('AC-02 other process samples are not counted', () => {
  assert.equal(st([sample('p', true), sample('q', false)]).y, 1);
});
test('AC-03 adding a sample reopens a finished task', () => {
  const done = [sample('p', true), sample('p', true)];
  assert.equal(st(done).state, 'xong');
  assert.deepEqual([st([...done, sample('p', false)]).x, st([...done, sample('p', false)]).y, st([...done, sample('p', false)]).state], [2, 3, 'dang']);
});
test('AC-04 unmarking goes back', () => {
  assert.equal(st([sample('p', true), sample('p', false)]).state, 'dang');
  assert.equal(st([sample('p', false), sample('p', false)]).state, 'chua');
});
test('AC-05/06 overdue', () => {
  const open = [sample('p', false)];
  assert.equal(st(open, '2026-12-10').overdue, true);
  assert.equal(st(open, '2026-12-11').overdue, false);
  assert.equal(st([sample('p', true)], '2026-12-01').overdue, false);
  assert.equal(st(open, null, '2999-01-01').overdue, false);
  assert.equal(st(open, '', '2999-01-01').overdue, false);
});
test('todayLocal formats a local date', () => assert.equal(todayLocal(new Date(2026, 11, 6)), '2026-12-06'));
test('AC-33 old ownerId counts as the one assignee', () => {
  assert.deepEqual(assigneesOf({ ownerId: 'u1' }), ['u1']);
  assert.deepEqual(assigneesOf({ assigneeIds: ['a', 'a', 'b'], ownerId: 'u1' }), ['a', 'b']);
  assert.deepEqual(assigneesOf({}), []);
});
test('AC-44 names label', () => {
  assert.equal(namesLabel([]), 'Chưa giao');
  assert.equal(namesLabel(['An', 'Bình']), 'An, Bình');
  assert.equal(namesLabel(['a', 'b', 'c', 'd', 'e']), 'a, b, c +2');
});

const proj = (steps, extra = {}) => ({ id: 'p1', processes: [{ id: 'pr', steps }], ...extra });
test('AC-14 task fields change detection', () => {
  const before = proj([{ id: 's1', title: 'A', assigneeIds: ['u1'] }, { id: 's2', title: 'B' }]);
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', title: 'Đổi tên', assigneeIds: ['u1'] }, { id: 's2', title: 'B' }])), false, 'rename ok');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', assigneeIds: ['u2'] }, { id: 's2' }])), true, 'reassign');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', assigneeIds: ['u1'], due: '2026-12-10' }, { id: 's2' }])), true, 'due');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', assigneeIds: ['u1'], taskNote: 'x' }, { id: 's2' }])), true, 'note');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', assigneeIds: ['u1'] }, { id: 's2' }, { id: 's3' }])), false, 'new empty step');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's1', assigneeIds: ['u1'] }, { id: 's2' }, { id: 's3', assigneeIds: ['u1'] }])), true, 'new step assigned');
  assert.equal(taskFieldsChanged(before, proj([{ id: 's2' }])), false, 'removed step');
  assert.equal(taskFieldsChanged(before, { ...proj([{ id: 's1', assigneeIds: ['u1'] }, { id: 's2' }]), purpose: 'x' }), true, 'purpose');
  assert.equal(taskFieldsChanged(proj([{ id: 's1', ownerId: 'u1' }]), proj([{ id: 's1', assigneeIds: ['u1'] }])), false, 'ownerId to assigneeIds is no change');
});
test('whole-workspace ownerChangeProblem sees assignee changes', () => {
  const ws = steps => ({ projects: [proj(steps)], charts: [] });
  assert.ok(ownerChangeProblem(ws([{ id: 's1' }]), ws([{ id: 's1', assigneeIds: ['u1'] }])));
  assert.equal(ownerChangeProblem(ws([{ id: 's1', assigneeIds: ['u1'] }]), ws([{ id: 's1', assigneeIds: ['u1'] }])), null);
});

const wsWith = (step, extra = {}) => ({ projects: [{ id: 'p1', ...extra, processes: [{ id: 'pr', steps: [{ id: 's1', ...step }] }] }], charts: [] });
test('AC-40..43 validation', () => {
  const ok = (step, extra) => validateWorkspace(wsWith(step, extra)).ok;
  assert.equal(ok({ assigneeIds: ['u1', 'u2'], due: '2026-12-10', taskNote: 'x'.repeat(1000) }, { purpose: 'y'.repeat(2000) }), true);
  assert.equal(ok({ taskNote: 'x'.repeat(1001) }), false);
  assert.equal(ok({}, { purpose: 'y'.repeat(2001) }), false);
  assert.equal(ok({ due: '10/12' }), false);
  assert.equal(ok({ due: '2026-13-45' }), false);
  assert.equal(ok({ due: null }), true);
  assert.equal(ok({ assigneeIds: ['u1', 'u1'] }), false);
  assert.equal(ok({ assigneeIds: ['../x'] }), false);
  assert.equal(ok({ assigneeIds: ['a'.repeat(65)] }), false);
  assert.equal(ok({ assigneeIds: 'u1' }), false);
});

test('whole procedure: one shared choice, mixed steps, and when a warning is due', () => {
  const s = (...ids) => ({ assigneeIds: ids });
  assert.deepEqual(sharedAssignees([]), []);
  assert.deepEqual(sharedAssignees([s(), s()]), []);
  assert.deepEqual(sharedAssignees([s('an'), { ownerId: 'an' }]), ['an']);
  assert.deepEqual(sharedAssignees([s('an', 'binh'), s('binh', 'an')]), ['an', 'binh']);
  assert.equal(sharedAssignees([s('an'), s()]), null);
  assert.equal(dropsStepAssignees([s('an'), s('an')], ['binh']), false, 'one person everywhere: a plain change');
  assert.equal(dropsStepAssignees([s('an'), s()], ['an']), false, 'only fills the gaps');
  assert.equal(dropsStepAssignees([s('an'), s('binh')], ['an']), true);
  assert.equal(dropsStepAssignees([s('an'), s()], []), true);
});
