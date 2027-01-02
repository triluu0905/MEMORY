import assert from 'node:assert/strict';
import test from 'node:test';
import {
  projectCode,
  samplesWithoutYield,
  searchProjects,
} from '../dist-server/src/lib/project-search.js';

// Stored data as another page reads it: never normalized, so fields may be missing.
const tree = [
  {
    id: 'a',
    name: 'Chiết pectin',
    samples: [
      { id: 's1', code: 'M1', steps: [{ chems: [{ name: 'Ethanol' }], res: { yield: '12,5' } }] },
      { id: 's2', code: 'M2', steps: [{ chems: [{ name: 'HCl' }] }] },
    ],
    children: [{ id: 'b', name: 'Nhánh' }],
  },
];

test('search finds projects, samples and chemicals in data that was never normalized', () => {
  assert.deepEqual(searchProjects(tree, 'nhánh'), [{ ty: 'Dự án', t: 'Nhánh', s: 'P1a', p: 'b' }]);
  assert.equal(searchProjects(tree, 'ethanol')[0].sid, 's1');
  assert.equal(searchProjects(tree, 'm2')[0].ty, 'Mẫu');
  assert.deepEqual(searchProjects(tree, '  '), []);
  assert.equal(projectCode(tree, 'a'), 'P1');
});

test('the bell counts samples that used a chemical and have no yield', () => {
  const { count, first } = samplesWithoutYield(tree);
  assert.equal(count, 1);
  assert.equal(first.s.id, 's2');
});
