import assert from 'node:assert/strict';
import test from 'node:test';
import { CHEMICAL_LIMITS, parseChemicalPatch, parseNewChemical } from '../dist-server/server/chemical-input.js';
import { validateWorkspace } from '../dist-server/server/workspace-validate.js';

// specs/chemical-master/ACCEPTANCE.md C13 (input rules) and C14 (trial data with masterId).
test('C13 new chemical: trims, collapses spaces, dedupes synonyms', () => {
  const r = parseNewChemical({ formula: '  H2SO4 ', name_en: 'Sulfuric   acid', cas: '7664-93-9', synonyms: ['Oil of vitriol', 'oil of vitriol', ' Vitriol '] });
  assert.deepEqual(r, { ok: true, value: { formula: 'H2SO4', nameEn: 'Sulfuric acid', cas: '7664-93-9', synonyms: ['Oil of vitriol', 'Vitriol'] } });
});

test('C13 new chemical: CAS and synonyms are optional', () => {
  const r = parseNewChemical({ formula: 'NaCl', name_en: 'Sodium chloride' });
  assert.equal(r.ok, true);
  assert.equal(r.value.cas, null);
  assert.deepEqual(r.value.synonyms, []);
});

test('C13 new chemical: rejects empty, long, wrong type, bad CAS, too many synonyms', () => {
  const ok = { formula: 'NaCl', name_en: 'Sodium chloride' };
  const cases = [
    [{ formula: '' }, 'invalid_formula'], [{ formula: '   ' }, 'invalid_formula'], [{ formula: 5 }, 'invalid_formula'],
    [{ formula: 'x'.repeat(CHEMICAL_LIMITS.formulaMax + 1) }, 'invalid_formula'],
    [{ name_en: '' }, 'invalid_name'], [{ name_en: 'x'.repeat(CHEMICAL_LIMITS.nameMax + 1) }, 'invalid_name'],
    [{ cas: '7664939' }, 'invalid_cas'], [{ cas: '7664-93-99' }, 'invalid_cas'],
    [{ synonyms: 'abc' }, 'invalid_synonyms'], [{ synonyms: [''] }, 'invalid_synonyms'],
    [{ synonyms: Array.from({ length: CHEMICAL_LIMITS.synonymsMax + 1 }, (_, i) => `s${i}`) }, 'invalid_synonyms']
  ];
  for (const [patch, code] of cases) {
    const r = parseNewChemical({ ...ok, ...patch });
    assert.equal(r.ok, false, JSON.stringify(patch).slice(0, 80));
    assert.equal(r.code, code);
  }
});

test('C13 patch: only present keys change, empty patch is an error, hidden must be boolean', () => {
  assert.deepEqual(parseChemicalPatch({ hidden: true }), { ok: true, value: { hidden: true } });
  assert.deepEqual(parseChemicalPatch({ cas: '' }), { ok: true, value: { cas: null } });
  assert.equal(parseChemicalPatch({}).code, 'empty_patch');
  assert.equal(parseChemicalPatch({ organization_id: 'x', id: 'y' }).code, 'empty_patch');
  assert.equal(parseChemicalPatch({ hidden: 'yes' }).code, 'invalid_hidden');
  assert.equal(parseChemicalPatch({ formula: '' }).code, 'invalid_formula');
});

test('C14 trial chemical with masterId is valid; old data without it is valid; markup in masterId is refused', () => {
  const doc = masterId => ({ projects: [{ id: 'p1', samples: [{ id: 's1', steps: [{ id: 't1', chems: [{ id: 'c1', name: 'H2SO4', amount: '1', unit: 'ml', ...(masterId === undefined ? {} : { masterId }) }] }] }] }] });
  assert.deepEqual(validateWorkspace(doc('3f1c2a9e-1b2c-4d5e-8f60-0123456789ab')), { ok: true });
  assert.deepEqual(validateWorkspace(doc(undefined)), { ok: true });
  assert.deepEqual(validateWorkspace(doc(null)), { ok: true });
  assert.equal(validateWorkspace(doc('<img src=x onerror=alert(1)>')).ok, false);
});

// ACCEPTANCE B3 (data checks) on the shipped shared list.
import { readFile } from 'node:fs/promises';
import { parseSeedFile, casChecksumOk } from '../dist-server/server/chemical-seed.js';

test('B3 shared list: 300 to 500 rows, every row valid, no duplicate keys or formula+name pairs, CAS check digits ok', async () => {
  const text = await readFile(new URL('../server/data/chemicals-shared.json', import.meta.url), 'utf8');
  const { source, rows } = parseSeedFile(text); // throws on any missing, duplicate or malformed row
  assert.ok(rows.length >= 300 && rows.length <= 500, `row count ${rows.length}`);
  assert.ok(source.length > 0);
  assert.ok(rows.every(r => r.formula && r.nameEn));
});

test('B3 seed file parser rejects bad rows', () => {
  const file = rows => JSON.stringify({ source: 's', columns: ['seedKey', 'formula', 'nameEn', 'cas', 'synonyms'], rows });
  assert.throws(() => parseSeedFile(file([['a', 'NaCl', 'Sodium chloride', '', []], ['a', 'KCl', 'Potassium chloride', '', []]])), /duplicate seedKey/);
  assert.throws(() => parseSeedFile(file([['a', 'NaCl', 'Sodium chloride', '', []], ['b', 'nacl', 'sodium chloride', '', []]])), /duplicate formula and name/);
  assert.throws(() => parseSeedFile(file([['a', '', 'X', '', []]])), /bad formula/);
  assert.throws(() => parseSeedFile(file([['a', 'NaCl', 'X', '7647-14-6', []]])), /bad CAS/);
  assert.equal(casChecksumOk('7647-14-5'), true);
});

// ACCEPTANCE C15 (label), C16 (search keys), C17 (order), tier C pure helpers.
import { chemicalLabel, formulaDisplay, normalizeSearch, searchChemicals } from '../dist-server/src/chemicals/chemicals.js';
const chem = (formula, name_en, scope = 'shared', synonyms = []) => ({ id: `${scope}-${formula}-${name_en}`, scope, formula, name_en, cas: null, synonyms });
const sample = [
  chem('H2SO4', 'Sulfuric acid', 'shared', ['Oil of vitriol']), chem('HCl', 'Hydrochloric acid'), chem('NaCl', 'Sodium chloride'),
  chem('CH3COOH', 'Acetic acid'), chem('H2O', 'Water'), chem('H2O2', 'Hydrogen peroxide'), chem('H2', 'Hydrogen'),
  chem('C2H6O', 'Ethanol'), chem('CH3COONa', 'Sodium acetate')
];

test('C15 label shows subscripts: H₂SO₄ - Sulfuric acid; coefficients stay plain', () => {
  assert.equal(chemicalLabel(sample[0]), 'H₂SO₄ - Sulfuric acid');
  assert.equal(formulaDisplay('CuSO4·5H2O'), 'CuSO₄·5H₂O');
  assert.equal(formulaDisplay('Fe(NO3)3'), 'Fe(NO₃)₃');
});

test('C16 search ignores case, spaces and subscripts; matches formula, name and synonym', () => {
  assert.equal(normalizeSearch(' H₂SO₄ '), 'h2so4');
  assert.equal(searchChemicals(sample, 'h2so4')[0].name_en, 'Sulfuric acid');
  assert.equal(searchChemicals(sample, 'H₂SO₄')[0].name_en, 'Sulfuric acid');
  assert.equal(searchChemicals(sample, 'sulfuric ACID')[0].formula, 'H2SO4');
  assert.equal(searchChemicals(sample, 'vitriol')[0].formula, 'H2SO4');
  assert.deepEqual(searchChemicals(sample, 'zzz'), []);
  assert.deepEqual(searchChemicals(sample, '   '), []);
});

test('C17 exact formula first, prefix before inside text, at most 8 rows', () => {
  assert.equal(searchChemicals(sample, 'h2')[0].formula, 'H2');
  assert.deepEqual(searchChemicals(sample, 'h2').map(c => c.formula).slice(0, 3), ['H2', 'H2O', 'H2SO4']);
  const names = searchChemicals(sample, 'acid').map(c => c.name_en);
  assert.deepEqual(names, ['Acetic acid', 'Sulfuric acid', 'Hydrochloric acid']);
  const many = Array.from({ length: 30 }, (_, i) => chem(`X${i}`, `Test ${i}`));
  assert.equal(searchChemicals(many, 'x').length, 8);
});

test('item 7: a lab row hides the shared row with the same formula and name and comes first', () => {
  const list = [chem('NaCl', 'Sodium chloride'), chem('NaCl', 'sodium chloride', 'lab'), chem('NaCl', 'Sodium chloride hexahydrate')];
  const found = searchChemicals(list, 'nacl');
  assert.deepEqual(found.map(c => c.scope), ['lab', 'shared']);
});
