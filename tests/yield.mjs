// Yield rule: η = m₁ / m₀ × 100, written by the app until the person types their own, with warnings for odd values.
import assert from 'node:assert/strict';
import test from 'node:test';
import { autoYield, calcYield, yieldWarning } from '../dist-server/src/lib/yield.js';

const mass = (m0, m1, extra = {}) => ({ m0: { v: m0, u: 'g' }, m1: { v: m1, u: 'g' }, yield: '', ...extra });

test('masses in different units and with a decimal comma', () => {
  assert.equal(calcYield({ m0: { v: '2,00', u: 'g' }, m1: { v: '1500', u: 'mg' } }), 75);
  assert.equal(calcYield({ m0: { v: '2' }, m1: { v: '1' } }), 50);
  assert.equal(calcYield({ m0: { v: '2', u: 'g' }, m1: { v: '1', u: 'mL' } }), null);
  assert.equal(calcYield({ m0: { v: '0' }, m1: { v: '1' } }), null);
});

test('fills the yield row, follows the masses, and clears its own value', () => {
  const res = mass('2', '1');
  autoYield(res);
  assert.deepEqual([res.yield, res.yAuto], ['50', true]);
  res.m1.v = '';
  autoYield(res);
  assert.deepEqual([res.yield, res.yAuto], ['', undefined]);
});

test('adds no yield row, and keeps a typed value while nothing can be calculated', () => {
  const none = { m0: { v: '2' }, m1: { v: '1' } };
  autoYield(none);
  assert.equal('yield' in none, false);
  const typed = mass('2', '', { yield: '80' });
  autoYield(typed);
  assert.equal(typed.yield, '80');
});

test('warns above 100, at or below 0, and on mixed units', () => {
  assert.match(yieldWarning(mass('1', '2')), /khối lượng lý thuyết/);
  assert.match(yieldWarning(mass('1', '2', { ytype: 'extract' })), /m₁ lớn hơn m₀/);
  assert.match(yieldWarning(mass('1', '0')), /lớn hơn 0/);
  assert.match(yieldWarning({ m0: { v: '1', u: 'g' }, m1: { v: '1', u: 'mL' } }), /cùng loại đơn vị/);
  assert.match(yieldWarning({ yield: '120' }), /lớn hơn 100%/);
  assert.equal(yieldWarning(mass('2', '1')), '');
});
