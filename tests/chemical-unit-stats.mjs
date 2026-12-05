import test from 'node:test';
import assert from 'node:assert/strict';
import { countUnits } from '../dist-server/server/chemical-unit-stats.js';

const chem = (masterId, unit) => ({ id: 'c', name: 'x', amount: '1', unit, ...(masterId ? { masterId } : {}) });
const space = (id, chems) => ({ id, projects: [{ id: 'p' + id, name: 'P', samples: [{ id: 's', steps: [{ chems }] }], children: [] }] });

test('counts per chemical and unit, labs are distinct', () => {
  const spaces = ['a', 'b', 'c'].map(id => space(id, [chem('hcl', 'mL'), chem('hcl', 'mL'), chem('hcl', 'g')]));
  const out = countUnits(spaces, 3);
  assert.deepEqual(out, [{ masterId: 'hcl', unit: 'mL', uses: 6, labs: 3 }, { masterId: 'hcl', unit: 'g', uses: 3, labs: 3 }]);
});
test('rows under the lab threshold are dropped', () => {
  assert.deepEqual(countUnits([space('a', [chem('hcl', 'mL')]), space('b', [chem('hcl', 'mL')])], 3), []);
});
test('free-text chemicals and empty units are ignored; output has no identifiers', () => {
  const out = countUnits(['a', 'b'].map(id => space(id, [chem('', 'g'), chem('naoh', ''), chem('naoh', 'g')])), 2);
  assert.deepEqual(out, [{ masterId: 'naoh', unit: 'g', uses: 2, labs: 2 }]);
  assert.deepEqual(Object.keys(out[0]).sort(), ['labs', 'masterId', 'unit', 'uses']);
});
test('bad shapes do not throw', () => {
  assert.deepEqual(countUnits([{ id: 'a', projects: null }, { id: 'b', projects: [{ id: 'x', samples: [{ steps: [{ chems: 'no' }] }] }] }], 1), []);
});
