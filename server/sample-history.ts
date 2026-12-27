type RecordValue = Record<string, unknown>;
export type FieldChange = { field: string; before: string; after: string };
export type SampleChange = { sampleId: string; sampleCode: string; type: 'created' | 'edited' | 'deleted'; changes: FieldChange[] };

function object(value: unknown): RecordValue { return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {}; }
function list(value: unknown): RecordValue[] { return Array.isArray(value) ? value.map(object) : []; }
function value(input: unknown): string {
  if (input == null || input === '') return '';
  if (typeof input === 'string' || typeof input === 'number' || typeof input === 'boolean') return String(input);
  return JSON.stringify(input);
}
function namedFile(input: unknown): string { return value(object(input).name); }
function quantity(input: unknown): string { const q = object(input); return [value(q.v), value(q.u)].filter(Boolean).join(' '); }
function fields(sample: RecordValue): Map<string, string> {
  const result = new Map<string, string>();
  result.set('Mã mẫu', value(sample.code));
  result.set('Ngày thực hiện', value(sample.date));
  list(sample.steps).forEach((step, index) => {
    const prefix = `Bước ${index + 1} · `;
    const add = (label: string, content: unknown) => result.set(prefix + label, value(content));
    add('Quy trình', step.procText);
    add('Tệp quy trình', namedFile(step.procFile));
    list(step.chems).forEach((chem, chemIndex) => {
      const name = `Hóa chất ${chemIndex + 1}`;
      add(name, chem.name);
      add(`${name} · Định lượng`, chem.amount == null || chem.amount === '' ? '' : [value(chem.amount), value(chem.unit)].filter(Boolean).join(' '));
      const concentration = object(object(step.cond).conc)[value(chem.id)];
      add(`${name} · Nồng độ`, quantity(concentration));
    });
    const cond = object(step.cond);
    add('pH', cond.pH);
    for (const [key, label] of [['temp', 'Nhiệt độ'], ['time', 'Thời gian'], ['hum', 'Độ ẩm'], ['pres', 'Áp suất']]) add(label, quantity(cond[key]));
    const res = object(step.res);
    add('Khối lượng ban đầu', quantity(res.m0));
    add('Khối lượng sau phản ứng', quantity(res.m1));
    add('Hiệu suất', res.yield);
    add('Hình ảnh', list(step.images).map(file => value(file.name)).filter(Boolean).join(', '));
    add('Ghi chú', step.note);
    add('Hoàn thành', step.done ? 'Có' : '');
  });
  return result;
}
/** Field definitions of one project by field id (specs/step-fields). */
type FieldNames = Map<string, { name: string; unit: string }>;
function fieldNames(project: RecordValue): FieldNames {
  const result: FieldNames = new Map();
  for (const process of list(project.processes)) for (const step of list(process.steps)) for (const field of list(step.fields))
    result.set(value(field.id), { name: value(field.name), unit: value(field.unit) });
  return result;
}
/** Values of the user's own fields. The key holds ids only, so renaming or reordering fields or steps is not a change (R19). */
function ownValues(sample: RecordValue): Map<string, { step: number; fieldId: string; text: string }> {
  const result = new Map<string, { step: number; fieldId: string; text: string }>();
  list(sample.steps).forEach((step, index) => {
    for (const [fieldId, stored] of Object.entries(object(step.values)))
      result.set(`${value(step.id) || index}:${fieldId}`, { step: index + 1, fieldId, text: value(object(stored).v) });
  });
  return result;
}
type Found = { sample: RecordValue; names: FieldNames };
function ownChanges(before: Found | undefined, after: Found | undefined): FieldChange[] {
  const old = before ? ownValues(before.sample) : new Map<string, never>();
  const now = after ? ownValues(after.sample) : new Map<string, never>();
  const changes: FieldChange[] = [];
  for (const key of new Set([...old.keys(), ...now.keys()])) {
    const a = old.get(key), b = now.get(key), at = b || a;
    if (!at || (a?.text || '') === (b?.text || '')) continue;
    // The newest name wins; a field deleted in this save still has its old one, and a lost one shows its id.
    const field = after?.names.get(at.fieldId) || before?.names.get(at.fieldId) || { name: at.fieldId, unit: '' };
    const shown = (text?: string) => text ? [text, field.unit].filter(Boolean).join(' ') : '';
    // "Trường riêng" keeps a field named "pH" apart from the built-in pH of the same step.
    changes.push({ field: `Bước ${at.step} · Trường riêng · ${field.name}`, before: shown(a?.text), after: shown(b?.text) });
  }
  return changes;
}
function samples(data: unknown): Map<string, Found> {
  const result = new Map<string, Found>();
  const visit = (projects: unknown) => list(projects).forEach(project => {
    const names = fieldNames(project);
    list(project.samples).forEach(sample => { if (typeof sample.id === 'string') result.set(sample.id, { sample, names }); });
    visit(project.children);
  });
  visit(object(data).projects);
  return result;
}

export function diffSamples(before: unknown, after: unknown): SampleChange[] {
  const oldSamples = samples(before), newSamples = samples(after);
  const changes: SampleChange[] = [];
  for (const id of new Set([...oldSamples.keys(), ...newSamples.keys()])) {
    const oldFound = oldSamples.get(id), newFound = newSamples.get(id);
    const oldSample = oldFound?.sample, newSample = newFound?.sample;
    const oldFields = oldSample ? fields(oldSample) : new Map<string, string>();
    const newFields = newSample ? fields(newSample) : new Map<string, string>();
    const changed = [...new Set([...oldFields.keys(), ...newFields.keys()])]
      .filter(field => (oldFields.get(field) || '') !== (newFields.get(field) || ''))
      .filter(field => !(oldSample && field === 'Ngày thực hiện' && !oldFields.get(field)))
      .map(field => ({ field, before: oldFields.get(field) || '', after: newFields.get(field) || '' }))
      .concat(ownChanges(oldFound, newFound));
    if (changed.length || !oldSample || !newSample) changes.push({
      sampleId: id, sampleCode: value((newSample || oldSample)?.code),
      type: !oldSample ? 'created' : !newSample ? 'deleted' : 'edited', changes: changed
    });
  }
  return changes;
}
