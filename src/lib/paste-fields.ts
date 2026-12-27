// Step fields as targets when pasting from Excel (specs/step-fields R18). Pure: no DOM, no store.
// A column of the paste can name a field of the target step as `f:<field id>`. Pasting never creates a field.
import { FIELD_VALUE_MAX, activeFields, sameName, sameUnit } from './step-fields.js';
import type { FieldId } from './paste-grid.js';
import type { ProcessStep, StepField } from './workspace-types.js';

export type ColumnId = FieldId | `f:${string}`;

export const fieldColumnId = (id: string): ColumnId => `f:${id}`;
/** The field id of a column, or an empty string for a built-in column. */
export const columnFieldId = (column: ColumnId): string =>
  column.startsWith('f:') ? column.slice(2) : '';

/** Fields that can take pasted text: the active ones of the step pasted into. */
export const pasteFields = (step: Pick<ProcessStep, 'fields'> | undefined): StepField[] =>
  step ? activeFields(step) : [];

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd');

/**
 * The one field a header cell names: `Điện áp`, `Điện áp (V)` or `Điện áp [V]`. A header with another unit is no
 * match, because its numbers would be stored under the wrong unit. `loose` also ignores Vietnamese accents.
 */
export function headerStepField(
  cell: string,
  fields: StepField[],
  loose = false,
): StepField | undefined {
  const text = cell.trim();
  const same = (a: string, b: string) => (loose ? sameName(plain(a), plain(b)) : sameName(a, b));
  const pairs: [string, string | null][] = [[text, null]];
  if (/[)\]]$/.test(text))
    for (let i = 1; i < text.length; i++)
      if (text[i] === '(' || text[i] === '[') pairs.push([text.slice(0, i), text.slice(i + 1, -1)]);
  const hits = fields.filter((f) =>
    pairs.some(([name, unit]) => same(name, f.name) && (unit === null || sameUnit(unit, f.unit))),
  );
  return hits.length === 1 ? hits[0] : undefined;
}

/* ---------- saved mappings ---------- */

export interface SavedColumns {
  cols: ColumnId[];
  /** Header cells when the mapping was saved: the lookup key drops units, and a field column depends on them. */
  head?: string[];
  /** Columns guessed as a field that the user set to something else. */
  off?: ColumnId[];
}

/** What to save, so that the next paste neither repeats a refused guess nor misses a field added later. */
export function savedColumns(
  cols: ColumnId[],
  header: string[],
  guess: ColumnId[],
  before?: SavedColumns,
): SavedColumns {
  const refused = guess.filter((g) => columnFieldId(g));
  const off = [...new Set([...(before?.off || []), ...refused])].filter((g) => !cols.includes(g));
  return { cols: cols.slice(), head: header.slice(0, cols.length), ...(off.length ? { off } : {}) };
}

/** A saved mapping for the step pasted into now. A field that step does not have is guessed again (F34). */
export function restoreColumns(
  saved: SavedColumns,
  header: string[],
  guess: ColumnId[],
  fields: StepField[],
): ColumnId[] {
  const active = new Set(fields.map((f) => fieldColumnId(f.id)));
  const keeps = (c: ColumnId, i: number) =>
    active.has(c) && (saved.head?.[i] ?? '') === (header[i] ?? '');
  const used = new Set(saved.cols.filter(keeps));
  return saved.cols.map((c, i) => {
    if (keeps(c, i)) return c;
    const g = guess[i];
    if (columnFieldId(g) && !used.has(g) && !saved.off?.includes(g)) {
      used.add(g);
      return g;
    }
    if (!columnFieldId(c)) return c;
    return columnFieldId(g) ? 'skip' : g;
  });
}

/* ---------- values ---------- */

/**
 * Text for each field column of one trial, as typed in Excel (R4): the first cell that has text. Blank cells give
 * nothing, so they never clear a value.
 */
export function fieldTexts(
  columns: ColumnId[],
  rows: number[],
  cell: (r: number, c: number) => string,
  report: (r: number, c: number, reason: string, value: string, level?: 'skip' | 'info') => void,
): Record<string, string> | undefined {
  const texts = new Map<string, string>();
  columns.forEach((column, c) => {
    const id = columnFieldId(column);
    const filled = rows
      .map((r) => ({ r, v: cell(r, c).replace(/\s*\n\s*/g, ' ') }))
      .filter((x) => x.v);
    if (!id || !filled.length) return;
    const [first, ...rest] = filled;
    if (texts.has(id)) report(first.r, c, 'field-twice', first.v);
    else if (first.v.length > FIELD_VALUE_MAX) report(first.r, c, 'too-long', first.v);
    else {
      texts.set(id, first.v);
      const other = rest.find((x) => x.v !== first.v);
      if (other) report(other.r, c, 'mixed', other.v, 'info');
    }
  });
  return texts.size ? Object.fromEntries(texts) : undefined;
}
