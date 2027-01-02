import assert from 'node:assert/strict';
import test from 'node:test';
import { dayOf, range, resultDates, stepDates } from '../dist-server/src/lib/report-timeline.js';

const at = (day) => new Date(2026, 11, day, 9).getTime();
const samples = [
  { date: '2026-12-08', steps: [{ done: at(9), res: {} }, { done: at(12), res: { yield: '80' } }] },
  { date: '2026-12-07', steps: [{ done: at(8), res: {} }, { done: 0, res: {} }] },
  { date: '2026-12-01', steps: [{ skip: true, done: at(1), res: { yield: '9' } }] },
];

test('a step spans its samples and ends when every trial is ticked', () => {
  assert.deepEqual(stepDates(samples, 0), {
    run: { from: '2026-12-07', to: '2026-12-08' }, finished: '2026-12-09', done: 2, total: 2,
  });
  assert.deepEqual([stepDates(samples, 1).finished, stepDates(samples, 1).done], [null, 1]);
  assert.deepEqual(stepDates([], 0), { run: null, finished: null, done: 0, total: 0 });
});

test('an old tick without a time gives no finish date', () => {
  assert.equal(dayOf(1), null);
  assert.equal(stepDates([{ date: '2026-12-07', steps: [{ done: 1 }] }], 0).finished, null);
});

test('result dates count trials with a result and measurements, never a skipped trial', () => {
  assert.deepEqual(resultDates(samples, ['2026-12-20', '', undefined]), { from: '2026-12-12', to: '2026-12-20' });
  assert.equal(resultDates([samples[1]], []), null);
  assert.equal(range([]), null);
});
