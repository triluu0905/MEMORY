// Step fields in Output and in exported files (specs/step-fields R17), and the one way to write a CSV cell.
// Pure, no DOM. Compiled for unit tests (tests/field-export.mjs) and bundled into the app.

import { strictNumber } from './result-fields.js';
import { activeFields, fieldColumns, fieldNumber, fieldValue } from './step-fields.js';
import type { ProcessStep, Project, Sample, TrialStep } from './workspace-types.js';

type FieldStep = Pick<ProcessStep, 'id' | 'fields'>;
type FieldProject = { processes: { id: string; steps: FieldStep[] }[] };

/** The procedure step a trial belongs to. Undefined when the procedure no longer has that step. */
export function trialStepOf(
  project: FieldProject | Project,
  sample: Pick<Sample, 'processId'>,
  index: number,
): FieldStep | undefined {
  return project.processes.find((pr) => pr.id === sample.processId)?.steps[index];
}

/** "name: value unit" for each active field with a value, written like the result lines. */
export function fieldLines(
  step: FieldStep | undefined,
  trial: Pick<TrialStep, 'values'>,
): string[] {
  if (!step) return [];
  return activeFields(step)
    .map((f) => ({ f, v: fieldValue(trial, f.id).trim() }))
    .filter((x) => x.v)
    .map(({ f, v }) => f.name + ': ' + v + (f.unit ? ' ' + f.unit : ''));
}

/** The same lines for the page. Names, units and values are the user's own text, so English leaves them alone. */
export function fieldLinesHtml(
  step: FieldStep | undefined,
  trial: Pick<TrialStep, 'values'>,
  esc: (text: string) => string,
): string[] {
  return fieldLines(step, trial).map((x) => '<span translate="no">' + esc(x) + '</span>');
}

export interface FieldExport {
  /** One heading per field: "name (unit)". */
  heads: string[];
  /** For each heading, whether the step has that field. */
  has(step: FieldStep | undefined): boolean[];
  /** The text of each column for one trial; empty where the step has no such field or no value. */
  texts(step: FieldStep | undefined, trial: Pick<TrialStep, 'values'>): string[];
}

/** One column per active field over all steps of these projects; same name and unit share a column. */
export function fieldExport(projects: (FieldProject | Project)[]): FieldExport {
  const columns = fieldColumns(projects.flatMap((p) => p.processes.flatMap((pr) => pr.steps)));
  return {
    heads: columns.map((c) => c.name + (c.unit ? ' (' + c.unit + ')' : '')),
    has: (step) => columns.map((c) => !!step && c.fields.has(step.id)),
    texts: (step, trial) =>
      columns.map((c) => {
        const id = step && c.fields.get(step.id);
        return id ? fieldValue(trial, id).trim() : '';
      }),
  };
}

/** A workbook cell: a real number when the whole text is one, otherwise the text as typed. */
export function numberOrText(text: string): string | number {
  return fieldNumber(text) ?? text;
}

/** A spreadsheet runs text that starts like this as a formula. A plain negative number, or a lone "-", is safe. */
function startsFormula(text: string): boolean {
  if (/^[=+@\t\r\n]/.test(text)) return true;
  return text.startsWith('-') && text !== '-' && strictNumber(text.trim()) === null;
}

/** One CSV cell: formula-like text gets a leading apostrophe, then the usual quoting. */
export function csvCell(raw: unknown): string {
  let text = String(raw ?? '');
  // A real number is never a formula, also when written as -1e-7.
  if (typeof raw !== 'number' && startsFormula(text)) text = "'" + text;
  return /[",\r\n;]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function csvText(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
