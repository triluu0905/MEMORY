import assert from 'node:assert/strict';
import test from 'node:test';
import { resultStats, stats } from '../dist-server/src/lib/report-stats.js';

test('stats use the n - 1 standard deviation', () => {
  const s = stats([2, 4, 4, 4, 5, 5, 7, 9]);
  assert.equal(s.mean, 5);
  assert.ok(Math.abs(s.sd - Math.sqrt(32 / 7)) < 1e-12);
  assert.ok(Math.abs(s.rsd - (Math.sqrt(32 / 7) / 5) * 100) < 1e-12);
  assert.deepEqual([s.n, s.min, s.max], [8, 2, 9]);
});

test('no value, one value and a zero mean', () => {
  assert.equal(stats([]), null);
  assert.deepEqual(stats([3]), { n: 1, mean: 3, sd: null, rsd: null, min: 3, max: 3 });
  assert.equal(stats([-1, 1]).rsd, null);
});

test('a sample counts once, units stay apart, skipped steps and text are left out', () => {
  const sample = (...res) => ({ steps: res.map((r) => ({ res: r })) });
  const skipped = { steps: [{ skip: true, res: { yield: '1' } }] };
  const rows = resultStats([
    sample({ yield: '50' }, { yield: '80,5' }),
    sample({ yield: 0, volume: { v: '5', u: 'mL' } }),
    sample({ volume: { v: '1', u: 'L' }, purity: { v: 'khoảng 9', u: '%' } }),
    skipped,
  ]);
  const yields = rows.find((r) => r.label === 'Hiệu suất');
  assert.deepEqual([yields.n, yields.min, yields.max], [2, 0, 80.5]);
  assert.deepEqual(rows.filter((r) => r.label === 'Thể tích').map((r) => r.unit), ['mL', 'L']);
  assert.equal(rows.some((r) => r.label === 'Độ tinh khiết'), false);
});
