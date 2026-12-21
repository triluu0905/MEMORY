/** Reads a spectrum from the original file and draws it. Nothing here is stored: points and peaks are recomputed every time a result is opened. */
export type Spec = { x: number[]; y: number[] };
export type Peak = { x: number; y: number };
export type Series = { name: string; color: string; spec: Spec };

export const SPECTRUM_FILE = /\.(csv|txt|xy|dat|jdx|dx|xrdml)$/i;
export const MAX_SPECTRUM_BYTES = 8 * 1024 * 1024;
const MAX_POINTS = 400_000;
const DRAW_POINTS = 1500;
export const SERIES_COLORS = [
  '#2E5C57',
  '#C1654E',
  '#1FB5BD',
  '#C9962E',
  '#5F4B8B',
  '#3B6FB6',
  '#8A8F2A',
  '#7A7A7A',
];
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function finish(x: number[], y: number[]): Spec {
  if (x.length < 3) throw new Error('Không tìm thấy đủ điểm số liệu (cần ít nhất 3 điểm)');
  if (x.length > MAX_POINTS) throw new Error('Tệp có quá nhiều điểm để vẽ');
  return { x, y };
}

/** Plain text: two numeric columns (x then y), any of comma, semicolon, tab or space between them. Header lines are skipped. */
function parseColumns(text: string): Spec {
  const x: number[] = [],
    y: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[#;%/]/.test(line)) continue;
    const cells = (
      /[;\t]/.test(line) ? line.replace(/,/g, '.').split(/[;\t]+/) : line.split(/[,\s]+/)
    )
      .map((c) => c.trim())
      .filter(Boolean);
    if (cells.length < 2 || !NUMBER.test(cells[0]!) || !NUMBER.test(cells[1]!)) continue;
    x.push(parseFloat(cells[0]!));
    y.push(parseFloat(cells[1]!));
  }
  return finish(x, y);
}

/** JCAMP-DX with plain numbers (XYDATA, XYPOINTS, PEAK TABLE). Compressed forms are refused with a clear message. */
function parseJcamp(text: string): Spec {
  const head: Record<string, string> = {};
  const lines = text.split(/\r?\n/);
  const x: number[] = [],
    y: number[] = [];
  let mode = '';
  const yRuns: number[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    const label = /^##\s*([^=]+?)\s*=\s*(.*)$/.exec(line);
    if (label) {
      const key = label[1]!.replace(/[\s_-]/g, '').toUpperCase();
      mode = key === 'XYDATA' ? 'xy' : key === 'XYPOINTS' || key === 'PEAKTABLE' ? 'pairs' : '';
      head[key] = label[2]!;
      continue;
    }
    if (!mode || !line || line.startsWith('$$')) continue;
    if (mode === 'pairs') {
      for (const pair of line.split(/[;\s]+/)) {
        const [a, b] = pair.split(',');
        if (a !== undefined && b !== undefined && NUMBER.test(a) && NUMBER.test(b)) {
          x.push(parseFloat(a));
          y.push(parseFloat(b));
        }
      }
    } else {
      const tokens = line.split(/[\s,]+/).filter(Boolean);
      if (!tokens.every((token) => NUMBER.test(token)))
        throw new Error('JCAMP-DX dạng nén chưa được hỗ trợ. Hãy xuất lại dạng số thường (AFFN)');
      yRuns.push(...tokens.slice(1).map(Number));
    }
  }
  if (!x.length && yRuns.length) {
    const first = parseFloat(head.FIRSTX ?? ''),
      last = parseFloat(head.LASTX ?? '');
    const xf = parseFloat(head.XFACTOR ?? '1') || 1,
      yf = parseFloat(head.YFACTOR ?? '1') || 1;
    if (!isFinite(first) || !isFinite(last)) throw new Error('JCAMP-DX thiếu FIRSTX hoặc LASTX');
    const step = yRuns.length > 1 ? (last - first) / (yRuns.length - 1) : 0;
    yRuns.forEach((value, index) => {
      x.push((first + index * step) * (head.FIRSTX ? 1 : xf));
      y.push(value * yf);
    });
  }
  return finish(x, y);
}

/** PANalytical .xrdml: one regular 2-theta axis plus an intensity list. */
function parseXrdml(text: string): Spec {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Tệp XRDML không đúng định dạng XML');
  const byName = (root: Document | Element, name: string): Element[] =>
    Array.from(root.getElementsByTagName('*')).filter((el) => el.localName === name);
  const points = byName(doc, 'dataPoints')[0];
  if (!points) throw new Error('Tệp XRDML không có dữ liệu (dataPoints)');
  const axis =
    byName(points, 'positions').find((el) => /theta/i.test(el.getAttribute('axis') || '')) ||
    byName(points, 'positions')[0];
  const start = parseFloat(byName(axis || points, 'startPosition')[0]?.textContent || ''),
    end = parseFloat(byName(axis || points, 'endPosition')[0]?.textContent || '');
  const counts = (byName(points, 'intensities')[0] || byName(points, 'counts')[0])?.textContent;
  const values = (counts || '')
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((v) => isFinite(v));
  if (!isFinite(start) || !isFinite(end) || values.length < 3)
    throw new Error('Tệp XRDML thiếu vị trí hoặc cường độ');
  const step = (end - start) / (values.length - 1);
  return finish(
    values.map((_, i) => start + i * step),
    values,
  );
}

export function parseSpectrum(name: string, text: string): Spec {
  if (text.length > MAX_SPECTRUM_BYTES)
    throw new Error('Tệp quá lớn để vẽ phổ (trên 8 MB). Vẫn có thể tải xuống');
  const lower = name.toLowerCase();
  if (/\.(jdx|dx)$/.test(lower)) return parseJcamp(text);
  if (lower.endsWith('.xrdml')) return parseXrdml(text);
  return parseColumns(text);
}

/** Keeps the highest and lowest point of every bin, so a narrow peak never disappears when the picture has fewer points than the file. */
export function reduce(spec: Spec, limit = DRAW_POINTS): Spec {
  const n = spec.x.length;
  if (n <= limit) return spec;
  const bins = Math.floor(limit / 2),
    size = n / bins,
    x: number[] = [],
    y: number[] = [];
  for (let b = 0; b < bins; b++) {
    const from = Math.floor(b * size),
      to = Math.min(n, Math.floor((b + 1) * size));
    let lo = from,
      hi = from;
    for (let i = from; i < to; i++) {
      if (spec.y[i]! < spec.y[lo]!) lo = i;
      if (spec.y[i]! > spec.y[hi]!) hi = i;
    }
    for (const i of lo < hi ? [lo, hi] : [hi, lo]) {
      x.push(spec.x[i]!);
      y.push(spec.y[i]!);
    }
  }
  return { x, y };
}

/** Local maxima that stand clearly above the baseline. At most 15, listed from left to right. */
export function findPeaks(spec: Spec): Peak[] {
  const { x, y } = spec,
    n = y.length;
  let lo = Infinity,
    hi = -Infinity;
  for (const v of y) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const range = hi - lo;
  if (!(range > 0)) return [];
  const w = Math.max(2, Math.floor(n / 80)),
    found: Peak[] = [];
  for (let i = 1; i < n - 1; i++) {
    const v = y[i]!;
    if (v < lo + 0.1 * range || !(v > y[i - 1]! && v >= y[i + 1]!)) continue;
    let top = true,
      floor = v;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) {
      if (y[j]! > v) {
        top = false;
        break;
      }
      if (y[j]! < floor) floor = y[j]!;
    }
    if (top && v - floor >= 0.08 * range) found.push({ x: x[i]!, y: v });
  }
  return found
    .sort((a, b) => b.y - a.y)
    .slice(0, 15)
    .sort((a, b) => a.x - b.x);
}

export function peaksCsv(peaks: Peak[], xLabel: string, yLabel: string): string {
  const q = (s: string) => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
  return [q(xLabel) + ',' + q(yLabel)].concat(peaks.map((p) => p.x + ',' + p.y)).join('\n');
}

function ticks(lo: number, hi: number, count = 6): number[] {
  const span = hi - lo || 1,
    raw = span / count,
    mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step)
    out.push(+v.toPrecision(12));
  return out;
}
const label = (v: number) =>
  Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3)
    ? v.toExponential(1)
    : String(+v.toPrecision(5));
const text = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type PlotOptions = {
  xLabel: string;
  yLabel: string;
  reverseX: boolean;
  normalize: boolean;
  peaks: Peak[];
  width?: number;
  height?: number;
};

/** A self-contained SVG with fixed colours, so the same text turns into a PNG without the page styles. */
export function plotSvg(series: Series[], o: PlotOptions): string {
  const W = o.width || 760,
    H = o.height || 380,
    L = 62,
    R = 18,
    T = 16,
    B = 50;
  const prepared = series.map((s) => {
    const spec = reduce(s.spec);
    if (!o.normalize) return { ...s, spec };
    let top = -Infinity,
      bottom = Infinity;
    for (const v of spec.y) {
      if (v > top) top = v;
      if (v < bottom) bottom = v;
    }
    const range = top - bottom || 1;
    return { ...s, spec: { x: spec.x, y: spec.y.map((v) => (v - bottom) / range) } };
  });
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const s of prepared)
    for (let i = 0; i < s.spec.x.length; i++) {
      const a = s.spec.x[i]!,
        b = s.spec.y[i]!;
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
    }
  if (!isFinite(x0)) {
    x0 = 0;
    x1 = 1;
    y0 = 0;
    y1 = 1;
  }
  if (x1 === x0) x1 = x0 + 1;
  const pad = (y1 - y0 || 1) * 0.06;
  y0 = o.normalize ? 0 : Math.min(y0, 0) === 0 ? 0 : y0 - pad;
  y1 += pad;
  const px = (v: number) =>
    o.reverseX
      ? L + ((x1 - v) / (x1 - x0)) * (W - L - R)
      : L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const py = (v: number) => H - B - ((v - y0) / (y1 - y0 || 1)) * (H - T - B);
  let g = '';
  for (const t of ticks(x0, x1))
    g += `<line x1="${px(t).toFixed(1)}" x2="${px(t).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="#e2e8f0"/><text x="${px(t).toFixed(1)}" y="${H - B + 16}" font-size="11" text-anchor="middle" fill="#334155">${text(label(t))}</text>`;
  for (const t of ticks(y0, y1, 5))
    g += `<line x1="${L}" x2="${W - R}" y1="${py(t).toFixed(1)}" y2="${py(t).toFixed(1)}" stroke="#e2e8f0"/><text x="${L - 6}" y="${(py(t) + 4).toFixed(1)}" font-size="11" text-anchor="end" fill="#334155">${text(label(t))}</text>`;
  const lines = prepared
    .map(
      (s) =>
        `<polyline fill="none" stroke="${s.color}" stroke-width="1.4" stroke-linejoin="round" points="${s.spec.x.map((a, i) => px(a).toFixed(1) + ',' + py(s.spec.y[i]!).toFixed(1)).join(' ')}"/>`,
    )
    .join('');
  const marks = o.normalize
    ? ''
    : o.peaks
        .map(
          (p) =>
            `<line x1="${px(p.x).toFixed(1)}" x2="${px(p.x).toFixed(1)}" y1="${(py(p.y) - 3).toFixed(1)}" y2="${(py(p.y) - 9).toFixed(1)}" stroke="#C1654E"/><text x="${px(p.x).toFixed(1)}" y="${(py(p.y) - 12).toFixed(1)}" font-size="10" text-anchor="middle" fill="#C1654E">${text(label(p.x))}</text>`,
        )
        .join('');
  const legend =
    prepared.length > 1
      ? prepared
          .map(
            (s, i) =>
              `<g transform="translate(${L + 8},${T + 12 + i * 15})"><rect width="12" height="3" y="-2" fill="${s.color}"/><text x="18" y="3" font-size="11" fill="#334155">${text(s.name.slice(0, 40))}</text></g>`,
          )
          .join('')
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${g}<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="none" stroke="#94a3b8"/>${lines}${marks}${legend}<text x="${(L + W - R) / 2}" y="${H - 8}" font-size="12" text-anchor="middle" fill="#0f172a">${text(o.xLabel)}</text><text transform="translate(14,${(T + H - B) / 2}) rotate(-90)" font-size="12" text-anchor="middle" fill="#0f172a">${text(o.normalize ? o.yLabel + ' (0 đến 1)' : o.yLabel)}</text></svg>`;
}
