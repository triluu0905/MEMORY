/* Pieces the two report templates share: the facts of the chosen samples, the yield figure, the statistics table. */
import { codeOf, finalYield } from '../core/tree';
import { esc, fmt } from '../core/util';
import { coord, fixed } from '../../ui/number';
import { sampleCond } from './report-results';
import { resultStats, stats, trialResults } from '../../lib/report-stats';
import { trialStepOf } from '../../lib/field-export';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import { chartSVG, charts } from '../calc/chart-plot';
import { nl } from './report';
import { XO } from './report-state';
import type { Project } from '../../lib/workspace-types';

export const shown = (key: string): boolean => !XO.hide.includes(key);
export const goalOf = (list: Project[]): string =>
  (XO.goal || '').trim() ||
  // A sub-project says what its own part is for.
  list
    .filter((p) => p.purpose.trim())
    .map((p, i) => (i || p !== list[0] ? p.name + ': ' : '') + p.purpose.trim())
    .join('\n');
export const pct = (n: number | null): string => (n == null ? '—' : fmt(n, 1) + ' %');
export const meanSd = (s: { mean: number; sd: number | null }): string =>
  fmt(s.mean, 1) + (s.sd == null ? '' : ' ± ' + fmt(s.sd, 1)) + ' %';

export type Row = { p: Project; s: Project['samples'][number]; y: number | null };
export function facts(list: Project[]) {
  const rows: Row[] = list.flatMap((p) => p.samples.map((s) => ({ p, s, y: finalYield(s) })));
  const measured = rows.filter((r): r is Row & { y: number } => r.y != null);
  const ranked = [...measured].sort((a, b) => b.y - a.y);
  return {
    rows,
    measured,
    ranked,
    yields: stats(measured.map((r) => r.y)),
    steps: trialProgress(rows.map((r) => r.s)),
    // A project label says nothing when every sample comes from one project.
    many: list.filter((p) => p.samples.length).length > 1,
  };
}

/** The conditions of a sample, after the chemicals that set it apart: those not used alike by every sample. */
export function setup(rows: Row[]): (s: Row['s']) => string {
  const uses = (s: Row['s']) =>
    s.steps
      .filter(isPresent)
      .flatMap((st) => st.chems)
      .filter((c) => c.name.trim())
      .map((c) => [c.name.trim(), [c.amount, c.amount && c.unit].filter(Boolean).join(' ')])
      .map((parts) => parts.filter(Boolean).join(' · '));
  const all = rows.map((r) => new Set(uses(r.s)));
  return (s) => {
    const own = [...new Set(uses(s))].filter((t) => !all.every((set) => set.has(t)));
    const cond = sampleCond(s);
    if (!own.length) return cond;
    return `<div>${own.map((t) => `<span>${esc(t)}</span>`).join('; ')}</div>${cond === '—' ? '' : cond}`;
  };
}

/** Every result of a sample except the yield, which has its own column. A later step replaces the same result. */
export function sampleResults(p: Project, s: Row['s']): string {
  const last = new Map<string, string>();
  s.steps.forEach((st, i) => {
    if (!isPresent(st)) return;
    const step = trialStepOf(p, s, i) as Project['processes'][number]['steps'][number] | undefined;
    for (const { label, unit, value } of trialResults(step, st))
      if (!(label === 'Hiệu suất' && unit === '%'))
        last.set(
          label + '\n' + unit,
          `<div><span>${esc(label)}</span>: <span translate="no">${esc(value + (unit ? ' ' + unit : ''))}</span></div>`,
        );
  });
  return [...last.values()].join('');
}

/** Notes pinned to the Output tab: what the lab marked as worth reading. */
export function pinnedNotes(list: Project[]): string {
  const rows = list.flatMap((p) =>
    p.samples.flatMap((s) =>
      s.steps.flatMap((st, i) => {
        const memo = isPresent(st) && st.out?.on ? (st.out.memo || '').trim() : '';
        return memo
          ? [
              `<li><b translate="no">${esc(s.code)}</b> · <span>Bước ${i + 1}</span>: <span translate="no">${nl(memo)}</span></li>`,
            ]
          : [];
      }),
    ),
  );
  return rows.length ? '<h4>Ghi chú đã ghim</h4><ul class="rp-hl">' + rows.join('') + '</ul>' : '';
}

/** Columns from zero, with the average as a dashed line when `average` is on. Colors come from the template's CSS class on the figure. */
export function yieldFigure(f: ReturnType<typeof facts>, average = false): string {
  const W = 700,
    H = 220,
    L = 40,
    B = 34,
    T = 14,
    R = average ? 56 : 8;
  const top = Math.max(...f.measured.map((r) => r.y), 0) * 1.08 || 1;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => top / s <= 6) ?? top;
  const max = Math.ceil(top / step) * step;
  const y = (v: number) => T + (H - T - B) * (1 - Math.max(v, 0) / max);
  const slot = (W - L - R) / f.measured.length;
  const width = Math.min(slot * 0.62, 38);
  const codes = f.measured.map((r) => (f.many ? codeOf(r.p) + '·' : '') + r.s.code);
  // A long code keeps its end, where sample numbers are. Codes are skipped evenly when they would touch.
  const label = (code: string) => (code.length > 12 ? '…' + code.slice(-11) : code);
  const every = Math.ceil((Math.max(...codes.map((c) => label(c).length)) * 7 + 4) / slot);
  let svg = '',
    values = '';
  for (let v = 0; v <= max + step / 2; v += step)
    svg +=
      `<path class="rp-ax" d="M${L} ${coord(y(v))}H${W - R}"/>` +
      `<text x="${L - 6}" y="${coord(y(v) + 3.5)}" text-anchor="end">${fmt(v, 1)}</text>`;
  f.measured.forEach((r, i) => {
    const x = L + slot * (i + 0.5);
    svg += `<rect x="${coord(x - width / 2)}" y="${coord(y(r.y))}" width="${coord(width)}" height="${coord(y(0) - y(r.y))}"/>`;
    if (slot >= 30)
      values += `<text class="rp-vl" x="${coord(x)}" y="${coord(y(r.y) - 4)}" text-anchor="middle">${fmt(r.y, 1)}</text>`;
    if (i % every === 0)
      svg += `<text x="${coord(x)}" y="${H - B + 15}" text-anchor="middle">${esc(label(codes[i]))}</text>`;
  });
  const mean = y(f.yields!.mean);
  return (
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hiệu suất theo mẫu">${svg}` +
    (average
      ? `<path class="rp-mean" d="M${L} ${coord(mean)}H${W - R}"/>` +
        `<text x="${W - R + 5}" y="${coord(mean + 3.5)}">TB ${fmt(f.yields!.mean, 1)}</text>`
      : '') +
    values +
    `<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle">Mẫu</text>` +
    `<text transform="translate(9 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">Hiệu suất (%)</text></svg>`
  );
}

/** A column of numbers keeps its decimals, so the digits line up. */
export const dec = (n: number | null, d = 2): string => (n == null ? '—' : fixed(n, d));

/** n, mean, SD, RSD and range of every kind of result. Empty when no result is a number. */
export function statsTable(list: Project[]): string {
  const owner = new Map<object, Project>(
    list.flatMap((p) => p.samples.map((s) => [s, p] as const)),
  );
  const rows = resultStats(
    list.flatMap((p) => p.samples),
    (s, i) => trialStepOf(owner.get(s)!, s as Row['s'], i),
  );
  if (!rows.length) return '';
  const heads = ['Chỉ tiêu', 'n', 'Trung bình', 'SD', 'RSD (%)', 'Nhỏ nhất', 'Lớn nhất'];
  return (
    '<table class="rp-tb rp-nm"><thead><tr>' +
    heads.map((h) => '<th>' + h + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr><td><span>' +
          esc(r.label) +
          '</span>' +
          (r.unit ? ' <span>(' + esc(r.unit) + ')</span>' : '') +
          '</td>' +
          [String(r.n), dec(r.mean), dec(r.sd), dec(r.rsd, 1), fmt(r.min), fmt(r.max)]
            .map((v) => '<td>' + v + '</td>')
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}

/** The saved charts of these projects, drawn. */
export function projectCharts(list: Project[]) {
  const ids = list.map((p) => p.id);
  return charts()
    .filter((c) => c.project && ids.includes(c.project))
    .map((c) => {
      const r = chartSVG(c, 760, 440);
      return { name: c.name, svg: r.svg, result: r.o.res || '' };
    });
}
