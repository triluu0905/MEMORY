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
type Step = Pick<ProcessStep, 'id' | 'fields'>;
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

function editError(
  project: ProjectLike,
  step: StepLike,
  id: string,
  draft: Draft,
): FieldError | null {
  const field = fieldsOf(step).find((f) => f.id === id);
  if (!field) return 'missing';
  const error = draftError(step, draft, id);
  if (error) return error;
  return tidy(draft.unit) !== field.unit && countValues(project, id) ? 'unit-locked' : null;
}

/** Rename, or change the unit while no trial has a value (R5, R6). On an error nothing changes. */
export function editField(
  project: ProjectLike,
  step: StepLike,
  id: string,
  draft: Draft,
): FieldError | null {
  const error = editError(project, step, id, draft);
  if (error) return error;
  const field = fieldsOf(step).find((f) => f.id === id)!;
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
export function fieldColumns(openSteps: Step[]): FieldColumn[] {
  return groupFields(openSteps, activeFields);
}

function groupFields(steps: Step[], pick: (step: Step) => StepField[]): FieldColumn[] {
  const columns = new Map<string, FieldColumn>();
  for (const step of steps) {
    for (const field of pick(step)) {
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

/* ---------- one field on every step of a procedure (D-88) ---------- */

/** The same field (name and unit) across the steps of one procedure. The dialog shows one row for each. */
export interface SharedField extends FieldColumn {
  /** The field id in the first step that has it. */
  id: string;
  /** Number of steps that show it. 0 means hidden; fewer than all steps means gray cells in the table. */
  shown: number;
}

export function sharedFields(steps: Step[]): SharedField[] {
  return groupFields(steps, fieldsOf).map((c) => ({
    ...c,
    id: [...c.fields.values()][0],
    shown: steps.filter((s) => activeFields(s).some((f) => f.id === c.fields.get(s.id))).length,
  }));
}
const shownFields = (steps: Step[]) => sharedFields(steps).filter((f) => f.shown);

/** The steps that have the field, each with its own field id. Empty when the field is gone. */
function holders(steps: Step[], id: string): [Step, string][] {
  const fields = sharedFields(steps).find((f) => f.id === id)?.fields;
  return fields ? steps.filter((s) => fields.has(s.id)).map((s) => [s, fields.get(s.id)!]) : [];
}

/** Values of the field in all steps, counted as in `countValues`. */
export function countShared(project: ProjectLike, field: FieldColumn): number {
  return [...field.fields.values()].reduce((n, id) => n + countValues(project, id), 0);
}

/* Each change below is checked on every step first, so an error leaves all steps as they were. */

export function addToSteps(steps: Step[], draft: Draft, newId: NewId): FieldError | null {
  if (!steps.length) return 'missing';
  for (const step of steps) {
    const error = fieldsOf(step).length >= FIELDS_MAX ? 'full' : draftError(step, draft);
    if (error) return error;
  }
  for (const step of steps) addField(step, draft, newId);
  return null;
}

export function editInSteps(
  project: ProjectLike,
  steps: Step[],
  id: string,
  draft: Draft,
): FieldError | null {
  const all = holders(steps, id);
  if (!all.length) return 'missing';
  for (const [step, own] of all) {
    const error = editError(project, step, own, draft);
    if (error) return error;
  }
  for (const [step, own] of all) editField(project, step, own, draft);
  return null;
}

export function removeFromSteps(
  project: ProjectLike,
  steps: Step[],
  id: string,
): FieldError | null {
  const all = holders(steps, id);
  if (!all.length) return 'missing';
  if (all.some(([, own]) => countValues(project, own))) return 'in-use';
  for (const [step, own] of all) removeField(project, step, own);
  return null;
}

export function hideInSteps(steps: Step[], id: string, hidden: boolean): FieldError | null {
  const all = holders(steps, id);
  if (!all.length) return 'missing';
  for (const [step, own] of all) setFieldHidden(step, own, hidden);
  return null;
}

/** Put the shown fields of each step in the order of `keys`. Hidden fields keep their places. */
function arrange(steps: Step[], keys: string[]): void {
  const shared = shownFields(steps);
  for (const step of steps) {
    const place = (f: StepField) =>
      keys.indexOf(shared.find((x) => x.fields.get(step.id) === f.id)!.key);
    const active = activeFields(step).sort((a, b) => place(a) - place(b));
    if (active.length) step.fields = fieldsOf(step).map((f) => (f.hidden ? f : active.shift()!));
  }
}

/**
 * Move a field to a place among the shown fields (R7). False, with nothing changed, when it did not move:
 * the place is not valid, or a field that only some steps have makes that order impossible.
 */
export function moveInSteps(steps: Step[], id: string, to: number): boolean {
  const order = shownFields(steps);
  const from = order.findIndex((f) => f.id === id);
  if (from < 0 || to < 0 || to >= order.length || to === from) return false;
  order.splice(to, 0, order.splice(from, 1)[0]);
  const keys = order.map((f) => f.key);
  const next = steps.map((s) => ({ ...s }));
  arrange(next, keys);
  if (shownFields(next).some((f, i) => f.key !== keys[i])) return false;
  steps.forEach((s, i) => {
    if (s.fields) s.fields = next[i].fields;
  });
  return true;
}

/**
 * Give every step the fields that only some steps show, so the table has no gray cells. A field is skipped
 * whole when a step is full or already uses its name with another unit.
 */
export function spreadFields(steps: Step[], newId: NewId): { added: number; skipped: number } {
  const order = shownFields(steps);
  let added = 0;
  let skipped = 0;
  for (const field of order) {
    if (field.shown === steps.length) continue;
    const without = steps.filter((s) => !field.fields.has(s.id));
    const blocked = without.some(
      (s) =>
        fieldsOf(s).length >= FIELDS_MAX || fieldsOf(s).some((f) => sameName(f.name, field.name)),
    );
    if (blocked) {
      skipped++;
      continue;
    }
    hideInSteps(steps, field.id, false);
    for (const step of without) addField(step, field, newId);
    added++;
  }
  if (added)
    arrange(
      steps,
      order.map((f) => f.key),
    );
  return { added, skipped };
}

/** Fields for a step added to a procedure: those every step shows. Undefined when there are none. */
export function fieldsForNewStep(steps: Step[], newId: NewId): StepField[] | undefined {
  const fields = shownFields(steps).filter((f) => f.shown === steps.length);
  return fields.length
    ? fields.map((f) => ({ id: newId(), name: f.name, unit: f.unit }))
    : undefined;
}

/* ---------- copy ---------- */

export type CopyResult = { ok: true; added: number; skipped: number } | { ok: false };

/**
 * Copy the shown fields of another procedure to every step, without values (R9). Names already used in any
 * step are skipped. When a step would pass the limit, nothing is copied and `ok` is false.
 */
export function copyToSteps(from: Step[], to: Step[], newId: NewId): CopyResult {
  const source = shownFields(from);
  const fresh = source.filter(
    (f, i) =>
      source.findIndex((x) => sameName(x.name, f.name)) === i &&
      !to.some((s) => fieldsOf(s).some((x) => sameName(x.name, f.name))),
  );
  if (to.some((s) => fieldsOf(s).length + fresh.length > FIELDS_MAX)) return { ok: false };
  for (const f of fresh) addToSteps(to, f, newId);
  return { ok: true, added: fresh.length, skipped: source.length - fresh.length };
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
