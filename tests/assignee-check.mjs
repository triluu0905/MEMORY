import assert from 'node:assert/strict';
import test from 'node:test';
import { addedAssignees } from '../dist-server/server/assignee-check.js';

const step = (id, extra = {}) => ({ id, title: id, ...extra });
const project = (id, steps, children = []) => ({ id, processes: [{ id: `pr-${id}`, steps }], children });

test('AC-11 only people newly added to a step are returned, with the project chain', () => {
  const before = { projects: [project('p1', [step('s1', { assigneeIds: ['an'] })], [project('p2', [step('s2')])])] };
  const after = { projects: [project('p1', [step('s1', { assigneeIds: ['an', 'binh'] })], [project('p2', [step('s2', { assigneeIds: ['lan'] })])])] };
  assert.deepEqual(addedAssignees(before, after), [{ projectId: 'p1', userId: 'binh', chain: ['p1'] }, { projectId: 'p2', userId: 'lan', chain: ['p2', 'p1'] }]);
});

test('AC-34 a legacy ownerId that stays on the step is not counted as added', () => {
  const before = { projects: [project('p1', [step('s1', { ownerId: 'an' })])] };
  const after = { projects: [project('p1', [step('s1', { assigneeIds: ['an'] })])] };
  assert.deepEqual(addedAssignees(before, after), []);
});

test('a new step that names someone counts, removing someone does not', () => {
  const before = { projects: [project('p1', [step('s1', { assigneeIds: ['an', 'binh'] })])] };
  const after = { projects: [project('p1', [step('s1', { assigneeIds: ['an'] }), step('s9', { assigneeIds: ['lan'] })])] };
  assert.deepEqual(addedAssignees(before, after).map(item => item.userId), ['lan']);
});
