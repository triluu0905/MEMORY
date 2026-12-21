// Paste a range from Excel into the sample table (specs/paste-grid). Pure: no DOM, no store.
// parseGrid splits clipboard text, guessColumns guesses what each column is, plan turns a grid plus a column mapping into changes.
import { normalizeSearch, type Chemical } from '../chemicals/chemicals.js';

export type FieldId =
  | 'skip'
  | 'code'
  | 'chemName'
  | 'amount'
  | 'unit'
  | 'amountUnit'
  | 'conc'
  | 'pH'
  | 'temp'
  | 'time'
  | 'stir'
  | 'hum'
  | 'pres'
  | 'm0'
  | 'm1'
  | 'yield'
  | 'note';
export type Layout = 'samples' | 'trial';

export const LIMITS = { rows: 200, cols: 20, chems: 20, newSamples: 100, templates: 20 } as const;

export const FIELDS: {
  id: FieldId;
  group: 'sample' | 'chem' | 'cond' | 'res' | 'note' | 'skip';
  vi: string;
  en: string;
}[] = [
  { id: 'skip', group: 'skip', vi: 'Bỏ qua', en: 'Skip' },
  { id: 'code', group: 'sample', vi: 'Mã mẫu', en: 'Sample code' },
  { id: 'chemName', group: 'chem', vi: 'Hóa chất', en: 'Chemical' },
  { id: 'amount', group: 'chem', vi: 'Lượng', en: 'Amount' },
  { id: 'unit', group: 'chem', vi: 'Đơn vị', en: 'Unit' },
  { id: 'amountUnit', group: 'chem', vi: 'Lượng kèm đơn vị', en: 'Amount with unit' },
  { id: 'conc', group: 'chem', vi: 'Nồng độ', en: 'Concentration' },
  { id: 'pH', group: 'cond', vi: 'pH', en: 'pH' },
  { id: 'temp', group: 'cond', vi: 'Nhiệt độ', en: 'Temperature' },
  { id: 'time', group: 'cond', vi: 'Thời gian', en: 'Time' },
  { id: 'stir', group: 'cond', vi: 'Tốc độ khuấy', en: 'Stirring speed' },
  { id: 'hum', group: 'cond', vi: 'Độ ẩm', en: 'Humidity' },
  { id: 'pres', group: 'cond', vi: 'Áp suất', en: 'Pressure' },
  { id: 'm0', group: 'res', vi: 'Khối lượng ban đầu', en: 'Initial mass' },
  { id: 'm1', group: 'res', vi: 'Khối lượng sau', en: 'Final mass' },
  { id: 'yield', group: 'res', vi: 'Hiệu suất', en: 'Yield' },
  { id: 'note', group: 'note', vi: 'Ghi chú', en: 'Note' },
];

/* ---------- text ---------- */

/** Split clipboard text into rows and cells. Handles CRLF, quoted cells with tabs or line breaks, and a trailing line break. */
export function parseGrid(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  while (rows.length && rows[rows.length - 1].every((c) => c.trim() === '')) rows.pop();
  return rows;
}

/** True when the clipboard text is a range (a tab or a line break), not a single cell. */
export function isRange(text: string): boolean {
  return /[\t\n]/.test(text.replace(/\r\n?/g, '\n').replace(/\n+$/, ''));
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
}
function headerKey(s: string): string {
  return fold(s)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const HEADER_ALIASES: [FieldId, string[]][] = [
  ['code', ['ma mau', 'ma', 'code', 'sample', 'sample code', 'sample id']],
  ['chemName', ['hoa chat', 'chat', 'chemical', 'chemicals', 'reagent', 'reagents']],
  ['amount', ['dinh luong', 'luong', 'so luong', 'amount', 'quantity', 'qty']],
  ['unit', ['don vi', 'unit', 'units']],
  ['conc', ['nong do', 'concentration', 'conc']],
  ['pH', ['ph']],
  ['temp', ['nhiet do', 'temperature', 'temp']],
  ['time', ['thoi gian', 'time', 'duration']],
  ['stir', ['toc do khuay', 'khuay', 'stirring', 'stirring speed', 'rpm']],
  ['hum', ['do am', 'humidity']],
  ['pres', ['ap suat', 'pressure']],
  [
    'm0',
    ['khoi luong ban dau', 'khoi luong dau', 'm0', 'initial mass', 'mass initial', 'starting mass'],
  ],
  ['m1', ['khoi luong sau', 'khoi luong sau phan ung', 'm1', 'final mass', 'mass final']],
  ['yield', ['hieu suat', 'yield']],
  ['note', ['ghi chu', 'nhan xet', 'note', 'notes', 'comment', 'comments', 'remark']],
  [
    'skip',
    [
      'hinh anh',
      'anh',
      'image',
      'images',
      'photo',
      'quy trinh',
      'quy trinh mau',
      'giai doan',
      'process',
      'procedure',
      'stt',
      'no',
      'xong',
      'done',
    ],
  ],
];

function headerField(cell: string): FieldId | null {
  const k = headerKey(cell);
  if (!k) return null;
  for (const [f, names] of HEADER_ALIASES) if (names.includes(k)) return f;
  return null;
}

/** The first row is a header when at least one cell names a field and the row has no unit-bearing numbers. */
export function looksLikeHeader(row: string[]): boolean {
  const hits = row.filter((c) => headerField(c) !== null).length;
  return hits > 0 && !row.some((c) => parseQty(c, 'amt').ok && c.trim() !== '' && /\d/.test(c));
}

/** Stable key of a header row, used to find a saved mapping. */
export function headerSignature(row: string[]): string {
  return row.map(headerKey).join('|');
}

/* ---------- numbers and units ---------- */

export type UnitKind = 'amt' | 'conc' | 'temp' | 'time' | 'pres' | 'mass' | 'rpm' | 'pct';

const UNIT_LISTS: Record<UnitKind, string[]> = {
  amt: ['g', 'mg', 'µg', 'kg', 'L', 'mL', 'µL', 'mol', 'mmol', 'giọt'],
  conc: ['M', 'mM', 'µM', '% w/v', '% v/v', 'g/L', 'mg/mL', 'ppm'],
  temp: ['°C', 'K', '°F'],
  time: ['s', 'min', 'h', 'ngày'],
  pres: ['atm', 'bar', 'kPa', 'Pa', 'mmHg'],
  mass: ['g', 'mg', 'µg', 'kg', 'L', 'mL', 'µL'],
  rpm: ['rpm'],
  pct: ['%'],
};
const UNIT_ALIASES: Record<UnitKind, Record<string, string>> = {
  amt: {
    g: 'g',
    gam: 'g',
    gram: 'g',
    mg: 'mg',
    ug: 'µg',
    mcg: 'µg',
    kg: 'kg',
    l: 'L',
    lit: 'L',
    ml: 'mL',
    ul: 'µL',
    mol: 'mol',
    mmol: 'mmol',
    giot: 'giọt',
    drop: 'giọt',
    drops: 'giọt',
  },
  conc: {
    m: 'M',
    mm: 'mM',
    um: 'µM',
    '% w/v': '% w/v',
    '%w/v': '% w/v',
    '% v/v': '% v/v',
    '%v/v': '% v/v',
    '%': '% v/v',
    'g/l': 'g/L',
    'mg/ml': 'mg/mL',
    ppm: 'ppm',
  },
  temp: {
    c: '°C',
    oc: '°C',
    '°c': '°C',
    'º c': '°C',
    'o c': '°C',
    do: '°C',
    'do c': '°C',
    k: 'K',
    f: '°F',
    '°f': '°F',
  },
  time: {
    s: 's',
    sec: 's',
    giay: 's',
    min: 'min',
    p: 'min',
    phut: 'min',
    m: 'min',
    h: 'h',
    hr: 'h',
    gio: 'h',
    ngay: 'ngày',
    d: 'ngày',
    day: 'ngày',
  },
  pres: { atm: 'atm', bar: 'bar', kpa: 'kPa', pa: 'Pa', mmhg: 'mmHg' },
  mass: { g: 'g', mg: 'mg', ug: 'µg', kg: 'kg', l: 'L', ml: 'mL', ul: 'µL' },
  rpm: { rpm: 'rpm', 'vong/phut': 'rpm' },
  pct: { '%': '%' },
};

/** Match unit text to a known unit of the kind. Case-insensitive, accents and the degree sign are forgiven. */
export function matchUnit(text: string, kind: UnitKind): string | null {
  const raw = text.trim();
  if (!raw) return null;
  const exact = UNIT_LISTS[kind].find((u) => u === raw);
  if (exact) return exact;
  const key = fold(raw).replace(/\s+/g, ' ').replace(/\.$/, '');
  const table = UNIT_ALIASES[kind];
  if (table[key]) return table[key];
  const tight = key.replace(/\s/g, '');
  return table[tight] || null;
}

export type Qty =
  | { ok: true; v: string; u: string | null; assumed?: boolean }
  | { ok: false; reason: 'number' | 'unit' | 'unreadable' };

/** `10ml`, `2,5 g`, `0.1M`, `60 độ`, `30p`. A bare number has no unit (`u` is null). */
export function parseQty(text: string, kind: UnitKind): Qty {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*(.*?)\s*$/.exec(text);
  if (!m) return { ok: false, reason: /\d/.test(text) ? 'unreadable' : 'number' };
  const v = m[1].replace(',', '.');
  if (!m[2]) return { ok: true, v, u: null };
  const u = matchUnit(m[2], kind);
  if (!u)
    return /\d/.test(m[2]) || /[-–]/.test(m[2])
      ? { ok: false, reason: 'unreadable' }
      : { ok: false, reason: 'unit' };
  const assumed = kind === 'conc' && fold(m[2]).replace(/\s/g, '') === '%';
  return assumed ? { ok: true, v, u, assumed: true } : { ok: true, v, u };
}

/** A plain number with a decimal point or a single comma. */
export function parseNumber(text: string): string | null {
  const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(text);
  return m ? m[1].replace(',', '.') : null;
}

function roundYield(v: string): string {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : v;
}

/* ---------- guess columns ---------- */

/** Guess a field per column from the header cell, then from the values. Unsure columns stay `skip`. */
export function guessColumns(header: string[] | null, rows: string[][], width: number): FieldId[] {
  const out: FieldId[] = [];
  for (let c = 0; c < width; c++) {
    const values = rows.map((r) => (r[c] || '').trim()).filter(Boolean);
    let f: FieldId | null = header ? headerField(header[c] || '') : null;
    if (f === 'amount' || f === 'unit') {
      if (
        f === 'amount' &&
        values.some((v) => {
          const q = parseQty(v, 'amt');
          return q.ok && q.u;
        })
      )
        f = 'amountUnit';
    }
    if (!f && values.length) {
      if (
        values.every((v) => {
          const q = parseQty(v, 'amt');
          return q.ok && q.u;
        })
      )
        f = 'amountUnit';
      else if (
        values.every((v) => {
          const q = parseQty(v, 'conc');
          return q.ok && q.u;
        })
      )
        f = 'conc';
    }
    out.push(f || 'skip');
  }
  return out;
}

/* ---------- plan ---------- */

export interface SampleCtx {
  id: string;
  code: string;
  stepDone: boolean;
  chemCount: number;
}
export interface ChemSet {
  slot: number;
  name?: string;
  masterId?: string | null;
  amount?: string;
  unit?: string;
  conc?: { v: string; u: string };
}
export interface SampleSet {
  code?: string;
  chems: ChemSet[];
  cond: Record<string, { v: string; u?: string } | string>;
  res: Record<string, { v: string; u: string } | string>;
  note?: string;
}
export interface Skip {
  row: number;
  col: number;
  field: FieldId;
  reason: string;
  value: string;
  level: 'skip' | 'info';
}
export interface PlanInput {
  grid: string[][];
  columns: FieldId[];
  layout: Layout;
  samples: SampleCtx[];
  startSample: number;
  startChem: number;
  master: Chemical[];
  usedCodes: Set<string>;
}
export type Plan =
  | {
      ok: false;
      reason:
        | 'limit-rows'
        | 'limit-cols'
        | 'limit-chems'
        | 'limit-new'
        | 'no-columns'
        | 'no-sample';
    }
  | {
      ok: true;
      existing: { sampleId: string; set: SampleSet }[];
      created: SampleSet[];
      skipped: Skip[];
      touched: number;
    };

const COND_KIND: Record<string, UnitKind | null> = {
  pH: null,
  temp: 'temp',
  time: 'time',
  stir: 'rpm',
  hum: 'pct',
  pres: 'pres',
};

function masterIndex(master: Chemical[]): Map<string, Chemical> {
  const idx = new Map<string, Chemical>();
  for (const c of master) {
    for (const n of [c.name_en, c.formula, ...(c.synonyms || [])]) {
      const k = normalizeSearch(n || '');
      if (k && !idx.has(k)) idx.set(k, c);
    }
  }
  return idx;
}

function blankSet(): SampleSet {
  return { chems: [], cond: {}, res: {} };
}

export function plan(input: PlanInput): Plan {
  const { grid, columns, layout, samples, master, usedCodes } = input;
  if (grid.length > LIMITS.rows) return { ok: false, reason: 'limit-rows' };
  if (columns.length > LIMITS.cols) return { ok: false, reason: 'limit-cols' };
  if (!columns.some((c) => c !== 'skip')) return { ok: false, reason: 'no-columns' };
  if (!samples.length) return { ok: false, reason: 'no-sample' };
  const skipped: Skip[] = [];
  const add = (
    row: number,
    col: number,
    reason: string,
    value: string,
    level: 'skip' | 'info' = 'skip',
  ): void => {
    skipped.push({ row: row + 1, col: col + 1, field: columns[col], reason, value, level });
  };
  const idx = masterIndex(master);
  const cell = (r: number, c: number): string => (grid[r] && grid[r][c] ? grid[r][c].trim() : '');
  const codeUsed = new Set<string>();

  /** Apply the chemical fields of one row to a ChemSet. Returns null when the row has no chemical data. */
  const chemOfRow = (r: number, slot: number): ChemSet | null => {
    const set: ChemSet = { slot };
    let any = false;
    columns.forEach((f, c) => {
      const v = cell(r, c);
      if (!v) return;
      if (f === 'chemName') {
        any = true;
        const hit = idx.get(normalizeSearch(v));
        if (hit) {
          set.name = hit.name_en;
          set.masterId = hit.id;
        } else {
          set.name = v;
          set.masterId = null;
          add(r, c, 'not-in-master', v, 'info');
        }
      } else if (f === 'amount') {
        const n = parseNumber(v);
        if (n === null) add(r, c, 'number', v);
        else {
          set.amount = n;
          any = true;
        }
      } else if (f === 'unit') {
        const u = matchUnit(v, 'amt');
        if (!u) add(r, c, 'unit', v);
        else {
          set.unit = u;
          any = true;
        }
      } else if (f === 'amountUnit') {
        const q = parseQty(v, 'amt');
        if ('reason' in q) add(r, c, q.reason, v);
        else {
          set.amount = q.v;
          if (q.u) set.unit = q.u;
          any = true;
        }
      } else if (f === 'conc') {
        const q = parseQty(v, 'conc');
        if ('reason' in q) add(r, c, q.reason, v);
        else {
          set.conc = { v: q.v, u: q.u || 'M' };
          any = true;
          if (q.assumed) add(r, c, 'assumed', v, 'info');
        }
      }
    });
    return any ? set : null;
  };

  /** One value per column for the whole trial or the row: first non-empty, report when later cells differ. */
  const scalarsOf = (rows: number[], set: SampleSet): void => {
    columns.forEach((f, c) => {
      if (
        f === 'skip' ||
        f === 'code' ||
        f === 'chemName' ||
        f === 'amount' ||
        f === 'unit' ||
        f === 'amountUnit' ||
        f === 'conc'
      )
        return;
      const filled = rows.map((r) => ({ r, v: cell(r, c) })).filter((x) => x.v);
      if (!filled.length) return;
      if (f === 'note') {
        const parts: string[] = [];
        filled.forEach((x) => {
          if (!parts.includes(x.v)) parts.push(x.v);
        });
        set.note = set.note ? set.note + '; ' + parts.join('; ') : parts.join('; ');
        return;
      }
      const first = filled[0];
      let value: { v: string; u?: string } | string | null = null;
      let sig = '';
      if (f === 'pH' || f === 'yield') {
        const n = parseNumber(first.v);
        if (n === null) {
          add(first.r, c, 'number', first.v);
          return;
        }
        value = f === 'yield' ? roundYield(n) : n;
        sig = String(value);
      } else {
        const kind: UnitKind = f === 'm0' || f === 'm1' ? 'mass' : (COND_KIND[f] as UnitKind);
        const q = parseQty(first.v, kind);
        if ('reason' in q) {
          add(first.r, c, q.reason, first.v);
          return;
        }
        const dflt = (
          {
            temp: '°C',
            time: 'min',
            stir: 'rpm',
            pres: 'atm',
            m0: 'g',
            m1: 'g',
            hum: '%',
          } as Record<string, string>
        )[f];
        value = { v: q.v, u: q.u || dflt };
        sig = q.v + (q.u || dflt);
      }
      const group = f === 'm0' || f === 'm1' || f === 'yield' ? set.res : set.cond;
      group[f] = f === 'hum' ? { v: (value as { v: string }).v } : value;
      for (const x of filled.slice(1)) {
        let other = '';
        if (f === 'pH' || f === 'yield') {
          const n = parseNumber(x.v);
          if (n === null) {
            add(x.r, c, 'number', x.v);
            continue;
          }
          other = String(f === 'yield' ? roundYield(n) : n);
        } else {
          const kind: UnitKind = f === 'm0' || f === 'm1' ? 'mass' : (COND_KIND[f] as UnitKind);
          const q = parseQty(x.v, kind);
          if ('reason' in q) {
            add(x.r, c, q.reason, x.v);
            continue;
          }
          other = q.v + (q.u || (value as { u?: string }).u || '');
        }
        if (other !== sig) {
          add(x.r, c, 'mixed', x.v, 'info');
          break;
        }
      }
    });
  };

  const codeOk = (r: number, c: number, code: string, ownCode: string | null): string | null => {
    if (code === ownCode) return null;
    if (usedCodes.has(code) || codeUsed.has(code)) {
      add(r, c, 'code-dup', code);
      return null;
    }
    codeUsed.add(code);
    return code;
  };
  const codeCol = columns.indexOf('code');

  if (layout === 'trial') {
    const target = samples[input.startSample] || samples[0];
    const rows = grid.map((_, i) => i);
    if (codeCol >= 0 && rows.some((r) => cell(r, codeCol)))
      add(
        rows.find((r) => cell(r, codeCol)) as number,
        codeCol,
        'code-in-trial',
        cell(rows.find((r) => cell(r, codeCol)) as number, codeCol),
        'info',
      );
    if (target.stepDone) {
      add(
        0,
        columns.findIndex((f) => f !== 'skip'),
        'done',
        target.code,
      );
      return { ok: true, existing: [], created: [], skipped, touched: 0 };
    }
    const set = blankSet();
    let slot = input.startChem;
    for (const r of rows) {
      const cs = chemOfRow(r, slot);
      if (cs) {
        set.chems.push(cs);
        slot++;
      }
    }
    if (set.chems.length > LIMITS.chems) return { ok: false, reason: 'limit-chems' };
    scalarsOf(rows, set);
    return { ok: true, existing: [{ sampleId: target.id, set }], created: [], skipped, touched: 1 };
  }

  /* layout 'samples': row k goes to sample k from the start sample, extra rows become new samples */
  const existing: { sampleId: string; set: SampleSet }[] = [];
  const created: SampleSet[] = [];
  grid.forEach((_, r) => {
    const target = samples[input.startSample + r];
    const set = blankSet();
    if (codeCol >= 0) {
      const code = cell(r, codeCol);
      if (code) {
        const ok = codeOk(r, codeCol, code, target ? target.code : null);
        if (ok) set.code = ok;
      }
    }
    if (target && target.stepDone) {
      if (columns.some((f, c) => f !== 'skip' && f !== 'code' && cell(r, c)))
        add(
          r,
          columns.findIndex((f) => f !== 'skip' && f !== 'code'),
          'done',
          target.code,
        );
      if (set.code !== undefined) existing.push({ sampleId: target.id, set });
      return;
    }
    const cs = chemOfRow(r, target ? input.startChem : 0);
    if (cs) set.chems.push(cs);
    scalarsOf([r], set);
    if (target) existing.push({ sampleId: target.id, set });
    else created.push(set);
  });
  if (created.length > LIMITS.newSamples) return { ok: false, reason: 'limit-new' };
  return { ok: true, existing, created, skipped, touched: existing.length + created.length };
}
