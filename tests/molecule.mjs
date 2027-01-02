import assert from 'node:assert/strict';
import test from 'node:test';
import { ATOMS, BONDS } from '../dist-server/src/pages/molecule.js';

// Chemists look at this page: the model must be aspirin, not something like it.
test('the landing page molecule is aspirin, C9H8O4', () => {
  const count = (element) => ATOMS.filter(([e]) => e === element).length;
  assert.deepEqual([count('C'), count('H'), count('O')], [9, 8, 4]);
  const valence = { C: 4, O: 2, H: 1 };
  ATOMS.forEach(([element], i) => {
    const bonds = BONDS.filter(([a, b]) => a === i || b === i);
    assert.equal(bonds.reduce((sum, bond) => sum + bond[2], 0), valence[element], `${element}${i}`);
  });
  for (const [a, b] of BONDS) {
    const length = Math.hypot(...[1, 2, 3].map((k) => ATOMS[a][k] - ATOMS[b][k]));
    assert.ok(length > 0.9 && length < 1.6, `bond ${a}-${b}: ${length.toFixed(2)} Å`);
  }
});
