// CSV export and import of a lab's chemicals (specs/chemical-master R22, R23).
import assert from 'node:assert/strict';
import test from 'node:test';
import { chemicalsCsv, readChemicalCsv, splitSynonyms, CSV_MAX_ROWS } from '../dist-server/src/lib/chemical-csv.js';

const head = 'Formula,English name,CAS,Other names';

test('an exported file reads back as the same chemicals', () => {
  const list = [
    { formula: 'C2H4Cl2', name_en: '1,2-Dichloroethane', cas: '107-06-2', synonyms: ['EDC', 'Ethylene "di"chloride'] },
    { formula: '=X', name_en: 'Muối ăn', cas: null, synonyms: [] },
  ];
  const back = readChemicalCsv(chemicalsCsv(list));
  assert.equal(back.ok, true);
  assert.deepEqual(back.rows.map(({ line, ...c }) => c), [list[0], { ...list[1], cas: '' }]);
});

test('semicolon and tab files, any column order, blank lines', () => {
  const a = readChemicalCsv('name_en;FORMULA\r\nWater;H2O\r\n;\r\nEthanol;C2H6O\r\n');
  assert.deepEqual(a.rows.map(r => [r.line, r.formula, r.name_en]), [[2, 'H2O', 'Water'], [4, 'C2H6O', 'Ethanol']]);
  assert.equal(readChemicalCsv('formula\tname\nH2O\tWater').rows[0].name_en, 'Water');
});

test('a file that cannot be read says why', () => {
  assert.equal(readChemicalCsv('').reason, 'empty');
  assert.equal(readChemicalCsv(head).reason, 'empty');
  assert.equal(readChemicalCsv('a,b\n1,2').reason, 'header');
  assert.equal(readChemicalCsv(head + '\nH2O,N\ufffdc').reason, 'encoding');
  assert.equal(readChemicalCsv(head + '\nH2O,Water'.repeat(CSV_MAX_ROWS + 1)).reason, 'too_many');
});

test('typed synonyms split on `;` only, so a name with a comma stays whole', () => {
  assert.deepEqual(splitSynonyms(' 1,2-Dichloroethane ; EDC;; '), ['1,2-Dichloroethane', 'EDC']);
});
