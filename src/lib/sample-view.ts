// Read-only "by sample" view of the experiments table (specs/sample-view). Pure: groups the existing trials
// by sample, one column per value name. Reads only; nothing here is stored.
// Compiled for unit tests (tests/sample-view.mjs) and bundled into the app. No DOM.

import { resultRows, strictNumber } from './result-fields.js';
import { fieldColumns, fieldNumber, fieldValue } from './step-fields.js';
import type { FieldColumn } from './step-fields.js';
import { isPresent, trialProgress } from './trial-progress.js';
import type { ProcessStep, Sample, TrialStep } from './workspace-types.js';

export type ColumnKind = 'chem' | 'conc' | 'cond' | 'res' | 'field' | 'note';
/** A condition the lab can record: key in `cond`, its label, and the unit used when none is stored. */
export interface Condition {
  key: string;
  label: string;
  unit: string;
}
export interface Cell {
  v: string;
  u: string;
}
export interface Column {
  id: string;
  kind: ColumnKind;
  label: string;
  /** The one unit of the column; empty when the values have none or differ. */
  unit: string;
  /** The values use different units, so each cell shows its own and there is no average (R5). */
  mixed: boolean;
}
export type Cells = Record<string, Cell>;
export interface StepRow {
  index: number;
  trial: TrialStep;
  date: string;
  cells: Cells;
}
export interface Group {
  sample: Sample;
  done: number;
  total: number;
  date: string;
  cells: Cells;
  rows: StepRow[];
}
export interface Average {
  codes: string[];
  excluded: string[];
  values: Record<string, number>;
  /** Per field column: counted samples whose value is not a number, so it is not in the average. */
  notNumber: Record<string, string[]>;
}
export interface SampleView {
  columns: Column[];
  groups: Group[];
  average: Average | null;
}

const KINDS: ColumnKind[] = ['chem', 'conc', 'cond', 'res', 'field', 'note'];
/** Kinds whose sample row takes the last recorded value (R7). Conditions stay with their step. */
const SUMMED: ColumnKind[] = ['chem', 'res', 'field', 'note'];

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

function trialValues(trial: TrialStep, conditions: Condition[]) {
  const out: { id: string; kind: ColumnKind; label: string; v: string; u: string }[] = [];
  const cond: Record<string, any> = trial.cond || {};
  const add = (kind: ColumnKind, key: string, label: string, v: unknown, u: unknown) => {
    if (text(v)) out.push({ id: kind + ':' + key, kind, label, v: text(v), u: text(u) });
  };
  for (const chem of trial.chems || []) {
    const name = text(chem.name);
    if (!name) continue;
    add('chem', name.toLowerCase(), name, chem.amount, chem.unit);
    const conc = cond.conc && cond.conc[chem.id];
    if (conc) add('conc', name.toLowerCase(), name, conc.v, conc.u || 'M');
  }
  for (const c of conditions) {
    if (c.key === 'pH') add('cond', c.key, c.label, cond.pH, '');
    else if (cond[c.key]) add('cond', c.key, c.label, cond[c.key].v, cond[c.key].u || c.unit);
  }
  for (const row of resultRows(trial.res)) {
    // Custom results are matched by their name, not by their position in the list.
    const key = row.key.startsWith('custom.') ? 'custom.' + row.label.toLowerCase() : row.key;
    add('res', key, row.label, row.value, row.unit);
  }
  add('note', 'note', 'Ghi chú', trial.note, '');
  return out;
}

const fieldKey = (column: FieldColumn) => 'field:' + column.key;

/** The sample groups, columns and average of one procedure's samples. `steps` gives the fields of each step. */
export function sampleView(
  samples: Sample[],
  conditions: Condition[],
  steps: Pick<ProcessStep, 'id' | 'fields'>[] = [],
): SampleView {
  const fields = fieldColumns(steps);
  const fieldCells = (trial: TrialStep, index: number) =>
    fields.flatMap((f) => {
      const id = steps[index] && f.fields.get(steps[index].id);
      const v = id ? fieldValue(trial, id).trim() : '';
      return v ? [{ id: fieldKey(f), kind: 'field' as const, label: f.name, v, u: f.unit }] : [];
    });
  const columns = new Map<string, Column & { units: Set<string>; order: number }>();
  const lastStep = samples.reduce((n, s) => Math.max(n, s.steps.length), 0) - 1;

  const groups: Group[] = samples.map((sample) => {
    const rows: StepRow[] = [];
    sample.steps.forEach((trial, index) => {
      if (!isPresent(trial)) return;
      const cells: Cells = {};
      for (const x of [...trialValues(trial, conditions), ...fieldCells(trial, index)]) {
        let col = columns.get(x.id);
        if (!col) {
          col = {
            id: x.id,
            kind: x.kind,
            label: x.label,
            unit: '',
            mixed: false,
            units: new Set(),
            // Fields keep the order of the procedure, not the order in which values appear.
            order:
              x.kind === 'field' ? fields.findIndex((f) => fieldKey(f) === x.id) : columns.size,
          };
          columns.set(x.id, col);
        }
        col.units.add(x.u);
        const had = cells[x.id];
        // The same chemical twice in one trial stays visible as two amounts.
        cells[x.id] = had
          ? { v: had.v + (had.u === x.u ? '' : ' ' + had.u) + '; ' + x.v, u: x.u }
          : { v: x.v, u: x.u };
      }
      rows.push({ index, trial, date: trial.date || sample.date || '', cells });
    });
    const cells: Cells = {};
    for (const row of rows)
      for (const [id, cell] of Object.entries(row.cells))
        if (SUMMED.includes(columns.get(id)!.kind)) cells[id] = cell;
    const { done, total } = trialProgress([sample]);
    return { sample, done, total, date: rows[0]?.date || sample.date || '', cells, rows };
  });

  const list: Column[] = [...columns.values()]
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.order - b.order)
    .map(({ units, order, ...col }) => ({
      ...col,
      mixed: units.size > 1,
      unit: units.size === 1 ? [...units][0] : '',
    }));

  return { columns: list, groups, average: average(groups, list, lastStep) };
}

/** Over the samples that finished the last step and recorded a yield there (R8). */
function average(groups: Group[], columns: Column[], lastStep: number): Average | null {
  const counted = groups.filter((g) =>
    g.rows.some((r) => r.index === lastStep && r.trial.done && r.cells['res:yield']),
  );
  if (!counted.length) return null;
  const values: Record<string, number> = {};
  const notNumber: Record<string, string[]> = {};
  for (const col of columns) {
    if (col.mixed || !['chem', 'res', 'field'].includes(col.kind)) continue;
    const nums = counted
      .map((g) => (g.cells[col.id] ? strictNumber(g.cells[col.id].v) : null))
      .filter((n): n is number => n !== null);
    if (col.kind === 'field') {
      const bad = counted.filter((g) => g.cells[col.id] && fieldNumber(g.cells[col.id].v) === null);
      if (bad.length) notNumber[col.id] = bad.map((g) => g.sample.code);
    }
    if (nums.length) values[col.id] = nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  return {
    codes: counted.map((g) => g.sample.code),
    excluded: groups.filter((g) => !counted.includes(g)).map((g) => g.sample.code),
    values,
    notNumber,
  };
}
