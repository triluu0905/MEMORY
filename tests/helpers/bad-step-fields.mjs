// Malformed shapes for specs/step-fields F43 to F45, shared by the unit test and the server test.
const f = (extra = {}) => ({ id: 'fa', name: 'Độ đục', unit: 'NTU', ...extra });
const many = n => Array.from({ length: n }, (_, i) => f({ id: `f${i}`, name: `Trường ${i}` }));
export const goodFields = [
  ['none', undefined], ['empty', []], ['twenty', many(20)], ['hidden', [f({ hidden: true })]], ['no unit', [f({ unit: '' })]],
  ['longest', [f({ name: 'x'.repeat(60), unit: 'x'.repeat(20) })]], ['same names', [f(), f({ id: 'fb' })]], ['JS name as id', [f({ id: 'constructor' })]],
];
export const badFields = [
  ['not a list', { 0: f() }], ['null', null], ['twenty one', many(21)], ['same id twice', [f(), f({ name: 'Khác' })]], ['not an object', ['fa']],
  ['unknown key', [f({ type: 'number' })]], ['bad id', [f({ id: 'a b' })]], ['no id', [{ name: 'x', unit: '' }]], ['number id', [f({ id: 5 })]], ['__proto__ id', [f({ id: '__proto__' })]],
  ['empty name', [f({ name: '' })]], ['blank name', [f({ name: '  ' })]], ['number name', [f({ name: 5 })]], ['long name', [f({ name: 'x'.repeat(61) })]],
  ['long unit', [f({ unit: 'x'.repeat(21) })]], ['no unit key', [{ id: 'fa', name: 'x' }]], ['text hidden', [f({ hidden: 'yes' })]], ['null hidden', [f({ hidden: null })]],
];
export const goodValues = [
  ['none', undefined], ['empty', {}], ['texts', { fa: { v: '<0,5' }, fb: { v: '0' }, fc: { v: '' } }], ['longest', { fa: { v: 'x'.repeat(40) } }],
  ['no such field', { gone: { v: '12' } }], ['JS name as id', { constructor: { v: '1' } }],
];
export const badValues = [
  ['list', [{ v: '1' }]], ['null', null], ['text', '12'], ['number', { fa: { v: 12 } }], ['array', { fa: { v: ['1'] } }], ['bare text', { fa: '12' }], ['no v', { fa: {} }],
  ['long', { fa: { v: 'x'.repeat(41) } }], ['unknown key', { fa: { v: '1', at: 5 } }], ['bad id', { 'a b': { v: '1' } }],
  ['__proto__ id', JSON.parse('{"__proto__":{"v":"1"}}')],
];
/** Every place that holds fields or values, live and in the Trash. */
const entry = (kind, item, extra = {}) => ({ id: 't1', kind, deletedAt: 5, label: 'x', deletedBy: { id: 'u', name: 'U' }, at: { index: 0 }, item, ...extra });
export const fieldPlaces = {
  'procedure step': fields => ({ processes: [{ id: 'pr1', name: 'P', steps: [{ id: 'ps1', name: 'S', fields }] }] }),
  'procedure in Trash': fields => ({ trash: [entry('procedure', { id: 'pr1', name: 'P', steps: [{ id: 'ps1', name: 'S', fields }] })] }),
  'step in Trash': fields => ({ trash: [entry('pstep', { id: 'ps1', name: 'S', fields })] }),
};
export const valuePlaces = {
  'sample': values => ({ samples: [{ id: 's1', code: 'A1', steps: [{ id: 'st1', values }] }] }),
  'sample in Trash': values => ({ trash: [entry('sample', { id: 's1', code: 'A1', steps: [{ id: 'st1', values }] })] }),
  'trial of a step in Trash': values => ({ trash: [entry('pstep', { id: 'ps1', name: 'S' }, { perSample: [{ sampleId: 's1', step: { id: 'st1', values } }] })] }),
};
