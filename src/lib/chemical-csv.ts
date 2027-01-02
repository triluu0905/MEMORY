// CSV export and import of a lab's own chemicals. Pure, no DOM. Unit tests: tests/chemical-csv.mjs.

import { csvText } from './field-export.js';
import { parseGrid } from './paste-text.js';

export type CsvChemical = { formula: string; name_en: string; cas: string; synonyms: string[] };
export type CsvRow = CsvChemical & { line: number };
export type CsvRead =
  | { ok: true; rows: CsvRow[] }
  | { ok: false; reason: 'empty' | 'encoding' | 'header' | 'too_many' };

export const CSV_HEADS = ['Formula', 'English name', 'CAS', 'Other names'];
export const CSV_MAX_ROWS = 2000;

const HEAD_NAMES: Record<keyof CsvChemical, string[]> = {
  formula: ['formula'],
  name_en: ['english name', 'name_en', 'name'],
  cas: ['cas'],
  synonyms: ['other names', 'synonyms'],
};

/** Synonyms typed or read as one text. Only `;` splits: a chemical name may hold a comma, such as 1,2-Dichloroethane. */
export const splitSynonyms = (text: string): string[] =>
  text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

/** The file starts with a BOM so Excel reads it as UTF-8. Synonyms share one cell, separated by `;`. */
export function chemicalsCsv(
  list: Array<Omit<CsvChemical, 'cas'> & { cas?: string | null }>,
): string {
  const rows = list.map((c) => [c.formula, c.name_en, c.cas ?? '', c.synonyms.join('; ')]);
  return '\ufeff' + csvText([CSV_HEADS, ...rows]) + '\n';
}

/** Excel writes `,`, `;` or a tab, depending on the computer's region. The header line tells which. */
function delimiterOf(head: string): string {
  return ['\t', ';', ','].find((d) => head.includes(d)) ?? ',';
}

/** One cell as typed: without the apostrophe the export puts before formula-like text. */
const clean = (cell: string | undefined) => (cell ?? '').trim().replace(/^'(?=[=+@-])/, '');

export function readChemicalCsv(source: string): CsvRead {
  // U+FFFD means the file was not saved as UTF-8; importing it would store broken names.
  if (source.includes('\ufffd')) return { ok: false, reason: 'encoding' };
  const text = source.replace(/^\ufeff/, '');
  const delimiter = delimiterOf(text.split(/[\r\n]/, 1)[0] ?? '');
  const grid = parseGrid(text, delimiter);
  if (grid.length < 2) return { ok: false, reason: 'empty' };
  const heads = grid[0]!.map((h) => h.trim().toLowerCase());
  const at = (key: keyof CsvChemical) => heads.findIndex((h) => HEAD_NAMES[key].includes(h));
  const [formula, name, cas, synonyms] = [at('formula'), at('name_en'), at('cas'), at('synonyms')];
  if (formula < 0 || name < 0) return { ok: false, reason: 'header' };
  const rows: CsvRow[] = [];
  grid.slice(1).forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    rows.push({
      line: i + 2,
      formula: clean(cells[formula]),
      name_en: clean(cells[name]),
      cas: clean(cells[cas]),
      synonyms: splitSynonyms(clean(cells[synonyms])),
    });
  });
  if (!rows.length) return { ok: false, reason: 'empty' };
  if (rows.length > CSV_MAX_ROWS) return { ok: false, reason: 'too_many' };
  return { ok: true, rows };
}
