/** Every number on screen is written here. Pure: no DOM and no imports, because lib/yield.ts is also
    compiled for the server tests. */

/** Up to `d` decimals, trailing zeros dropped; "—" when there is no number. */
export function fmt(n: number | null | undefined, d = 2): string {
  if (n == null || !isFinite(n)) return '—';
  const text = (+n).toFixed(d ?? 2);
  // Trim only after a decimal point, or 100 with no decimals would become 1.
  const s = text.includes('.') ? text.replace(/\.?0+$/, '') : text;
  // A tiny negative rounds to "-0"; show it as 0.
  return s === '-0' ? '0' : s;
}

/** Exactly `d` decimals. */
export const fixed = (n: number, d: number): string => (+n).toFixed(d);

/** Calculator results: powers of ten for very large or very small values. Returns HTML. */
export function sci(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    const e = Math.floor(Math.log10(a));
    return fmt(v / Math.pow(10, e), 3) + '×10<sup>' + e + '</sup>';
  }
  return fmt(v, a >= 100 ? 2 : a >= 1 ? 4 : 5);
}

/** Chart axis label, plain text. */
export const axisLabel = (v: number): string =>
  Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3)
    ? v.toExponential(1)
    : String(+v.toPrecision(5));

/** Removes floating point noise from a computed value, such as 0.30000000000000004. */
export const tidy = (v: number): number => +v.toPrecision(12);

/** A position in an SVG drawing. */
export const coord = (n: number): string => n.toFixed(1);

/** Two decimals with the reader's decimal mark; pass locale() from lib/i18n. */
export const localDecimals = (n: number, locale: string): string =>
  n.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function sizeText(bytes: number): string {
  return bytes >= 1048576
    ? fixed(bytes / 1048576, 1) + ' MB'
    : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}
