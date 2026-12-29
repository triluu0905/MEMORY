// Number fields the user adds to a procedure step (specs/step-fields, D-74). Every rule about them lives here,
// so the table, dialogs, exports and server read fields and values the same way. No DOM, no I/O.
// Field ids and values come from stored documents: read them with own-property checks only (F45).
// Compiled for unit tests (tests/step-fields.mjs) and bundled into the app.

import { hasResultValue, strictNumber } from './result-fields.js';
import type { FieldValue, ProcessStep, StepField, TrialStep } from './workspace-types.js';

export const FIELDS_MAX = 20;
export const FIELD_NAME_MAX = 60;
export const FIELD_UNIT_MAX = 20;
export const FIELD_VALUE_MAX = 40;

type StepLike = Pick<ProcessStep, 'fields'>;
type TrialLike = Pick<TrialStep, 'values'>;
type NewId = () => string;

/* ---------- names, units, ids ---------- */

/** Text as stored: no outer spaces, single inner spaces, one Unicode form for Vietnamese letters. */
export const tidy = (text: string) => text.normalize('NFC').trim().replace(/\s+/g, ' ');
export const nameKey = (name: string) => tidy(name).toLowerCase();
/** Units keep their case (mM is not MM). The Greek mu and the micro sign look the same, so they are the same. */
export const unitKey = (unit: string) => tidy(unit).replace(/\u03bc/g, '\u00b5');

export const sameName = (a: string, b: string) => nameKey(a) === nameKey(b);
export const sameUnit = (a: string, b: string) => unitKey(a) === unitKey(b);
const sameField = (a: StepField, b: StepField) =>
  sameName(a.name, b.name) && sameUnit(a.unit, b.unit);

/** `__proto__` fits the pattern but would write to the prototype instead of the document. */
export function isFieldId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) && id !== '__proto__';
}

/* ---------- fields of one step ---------- */

export function fieldsOf(step: StepLike): StepField[] {
  return step.fields || [];
}
export function activeFields(step: StepLike): StepField[] {
  return fieldsOf(step).filter((f) => !f.hidden);
}

export type FieldError =
  | 'full'
  | 'missing'
  | 'name-empty'
  | 'name-long'
  | 'name-taken'
  | 'unit-long'
  | 'unit-locked'
  | 'in-use';
type Draft = { name: string; unit: string };

function draftError(step: StepLike, draft: Draft, selfId?: string): FieldError | null {
  const name = tidy(draft.name);
  if (!name) return 'name-empty';
  if (name.length > FIELD_NAME_MAX) return 'name-long';
  if (fieldsOf(step).some((f) => f.id !== selfId && sameName(f.name, name))) return 'name-taken';
  if (tidy(draft.unit).length > FIELD_UNIT_MAX) return 'unit-long';
  return null;
}

/** Add a field at the end. On an error nothing changes and the reason is returned. */
export function addField(step: StepLike, draft: Draft, newId: NewId): FieldError | null {
  if (fieldsOf(step).length >= FIELDS_MAX) return 'full';
  const error = draftError(step, draft);
  if (error) return error;
  step.fields = [
    ...fieldsOf(step),
    { id: newId(), name: tidy(draft.name), unit: tidy(draft.unit) },
  ];
  return null;
}

/** Rename, or change the unit while no trial has a value (R5, R6). On an error nothing changes. */
export function editField(
  project: ProjectLike,
  step: StepLike,
  id: string,
  draft: Draft,
): FieldError | null {
  const field = fieldsOf(step).find((f) => f.id === id);
  if (!field) return 'missing';
  const error = draftError(step, draft, id);
  if (error) return error;
  if (tidy(draft.unit) !== field.unit && countValues(project, id)) return 'unit-locked';
  field.name = tidy(draft.name);
  field.unit = tidy(draft.unit);
  return null;
}

/** Delete a field no trial has a value for. A field with values can only be hidden. */
export function removeField(project: ProjectLike, step: StepLike, id: string): FieldError | null {
  if (!fieldsOf(step).some((f) => f.id === id)) return 'missing';
  if (countValues(project, id)) return 'in-use';
  const rest = fieldsOf(step).filter((f) => f.id !== id);
  if (rest.length) step.fields = rest;
  else delete step.fields;
  return null;
}

/** Hide a field or show it again. Its values stay (R8). */
export function setFieldHidden(step: StepLike, id: string, hidden: boolean): FieldError | null {
  const field = fieldsOf(step).find((f) => f.id === id);
  if (!field) return 'missing';
  if (hidden) field.hidden = true;
  else delete field.hidden;
  return null;
}

/** Move a field to a place among the active fields (R7). Hidden fields keep their places. False when nothing moved. */
export function moveField(step: StepLike, id: string, to: number): boolean {
  const active = activeFields(step);
  const from = active.findIndex((f) => f.id === id);
  if (from < 0 || to < 0 || to >= active.length || to === from) return false;
  active.splice(to, 0, active.splice(from, 1)[0]);
  step.fields = fieldsOf(step).map((f) => (f.hidden ? f : active.shift()!));
  return true;
}

/* ---------- values ---------- */

/** The text the user typed, or an empty string. */
export function fieldValue(trial: TrialLike, id: string): string {
  const values = trial.values;
  const v = values && Object.hasOwn(values, id) ? values[id]?.v : '';
  return hasResultValue(v) ? String(v) : '';
}
export function hasFieldValue(trial: TrialLike, id: string): boolean {
  return fieldValue(trial, id) !== '';
}

/** Store the text exactly as typed (R4); blank text removes the key. False when refused: bad id or too long. */
export function setFieldValue(trial: TrialLike, id: string, text: string): boolean {
  if (!isFieldId(id) || text.length > FIELD_VALUE_MAX) return false;
  if (hasResultValue(text)) {
    trial.values = { ...trial.values, [id]: { v: text } };
  } else if (trial.values && Object.hasOwn(trial.values, id)) {
    delete trial.values[id];
    if (!Object.keys(trial.values).length) delete trial.values;
  }
  return true;
}

/** The number to average, or null for "Không phải số". Reads 12,5 and 12.5 as the same number. */
export function fieldNumber(text: string): number | null {
  return strictNumber(text.trim());
}

interface ProjectLike {
  samples: { steps?: TrialLike[] }[];
  /** Trash entries: a sample keeps its trials in `item.steps`, a procedure step in `perSample`. */
  trash?: { kind: string; item?: any; perSample?: { step: TrialLike }[] }[];
}

/**
 * How many trials have a value for this field. Looks at every trial in the project, including samples taken
 * off the step (`skip`) and the trash. Searching by id alone is safe because ids are unique, and it still
 * works when a trashed sample no longer lines up with the steps of its procedure.
 */
export function countValues(project: ProjectLike, id: string): number {
  const trials: (TrialLike | null | undefined)[] = project.samples.flatMap((s) => s.steps || []);
  for (const entry of project.trash || []) {
    if (entry.kind === 'sample') trials.push(...(entry.item?.steps || []));
    if (entry.perSample) trials.push(...entry.perSample.map((x) => x.step));
  }
  return trials.filter((t) => t && hasFieldValue(t, id)).length;
}

/* ---------- table columns ---------- */

export interface FieldColumn {
  key: string;
  name: string;
  unit: string;
  /** Step id to field id. A step that is not here has no such field: its cell is gray. */
  fields: Map<string, string>;
}

/** Columns for the open steps, in step order then field order; same name and unit share one column (R2). */
export function fieldColumns(openSteps: Pick<ProcessStep, 'id' | 'fields'>[]): FieldColumn[] {
  const columns = new Map<string, FieldColumn>();
  for (const step of openSteps) {
    for (const field of activeFields(step)) {
      // The server accepts two equal names in one step; each still gets its own column so no value is out of sight.
      let key = '';
      for (let n = 0; !key || columns.get(key)?.fields.has(step.id); n++)
        key = JSON.stringify([nameKey(field.name), unitKey(field.unit), n]);
      const column = columns.get(key);
      if (column) column.fields.set(step.id, field.id);
      else
        columns.set(key, {
          key,
          name: field.name,
          unit: field.unit,
          fields: new Map([[step.id, field.id]]),
        });
    }
  }
  return [...columns.values()];
}

/* ---------- copy ---------- */

export type CopyResult = { ok: true; added: number; skipped: number } | { ok: false };

/**
 * Copy the active fields of another step, without values (R9). Names already in the target are skipped.
 * When the result would pass the limit, nothing is copied and `ok` is false.
 */
export function copyFields(from: StepLike, to: StepLike, newId: NewId): CopyResult {
  const next = [...fieldsOf(to)];
  const source = activeFields(from);
  for (const f of source)
    if (!next.some((x) => sameName(x.name, f.name)))
      next.push({ id: newId(), name: f.name, unit: f.unit });
  if (next.length > FIELDS_MAX) return { ok: false };
  const added = next.length - fieldsOf(to).length;
  if (added) to.fields = next;
  return { ok: true, added, skipped: source.length - added };
}

/** Fields for a cloned step: all of them, hidden ones too, with new ids (R10). Undefined when there are none. */
export function cloneFields(step: StepLike, newId: NewId): StepField[] | undefined {
  const fields = fieldsOf(step);
  return fields.length ? fields.map((f) => ({ ...f, id: newId() })) : undefined;
}

/**
 * Values of a copied trial for the step it is pasted into (R11). A value follows a field with the same name
 * and unit; `dropped` counts the values that found no such field.
 */
export function carryValues(
  trial: TrialLike,
  from: StepLike,
  to: StepLike,
): { values: Record<string, FieldValue> | undefined; dropped: number } {
  const out: TrialLike = {};
  let dropped = 0;
  for (const id of Object.keys(trial.values || {})) {
    if (!hasFieldValue(trial, id)) continue;
    const source = fieldsOf(from).find((f) => f.id === id);
    const target =
      source && fieldsOf(to).find((f) => sameField(f, source) && !hasFieldValue(out, f.id));
    if (!target || !setFieldValue(out, target.id, fieldValue(trial, id))) dropped++;
  }
  return { values: out.values, dropped };
}
