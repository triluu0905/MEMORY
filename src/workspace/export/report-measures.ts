/* Measurements (XRD, FTIR…) in the report templates: facts, the drawn spectrum with its peaks, and pictures. */
import { axisLabel } from '../../ui/number';
import { paVisible } from '../../access/project-access-ui';
import { fileUrl, isImage, linkText, typeLabel, type Analysis } from '../analysis/analysis';
import { LABELS, load, loaded } from '../analysis/analysis-load';
import { SERIES_COLORS, SPECTRUM_FILE, findPeaks, plotSvg } from '../analysis/analysis-spectrum';
import { esc, fdate } from '../core/util';
import { typeAttr } from '../../lib/lab-catalog';
import { nl } from './report-common';
import { XO } from './report-state';
import type { Project } from '../../lib/workspace-types';

/** Measurements of the chosen samples, and those linked to no sample, by type and then date. */
export function measures(list: Project[]): Analysis[] {
  if (!XO.meas) return [];
  return list
    .flatMap((p) => {
      const ids = new Set(p.samples.map((s) => s.id));
      const all: Analysis[] = paVisible(p.id) ? p.analyses || [] : [];
      return all.filter((a) => !a.links?.length || a.links.some((l) => ids.has(l.sid)));
    })
    .sort((a, b) => a.type.localeCompare(b.type) || (a.date || '').localeCompare(b.date || ''));
}

const spectra = (list: Project[]) =>
  measures(list).flatMap((a) => (a.files || []).filter((f) => SPECTRUM_FILE.test(f.name)));
const failed = new Set<string>();
/** Read the files not read yet. True when there is something new to draw. A file that cannot be read stays listed by name. */
export async function loadSpectra(list: Project[]): Promise<boolean> {
  const todo = spectra(list).filter((f) => !loaded(f.id) && !failed.has(f.id));
  await Promise.all(todo.map((f) => load(f.id, f.name).catch(() => failed.add(f.id))));
  return todo.length > 0;
}

type Fig = (title: string, body: string, kind?: string) => string;
export function measuresHTML(list: Project[], fig: Fig): string {
  const owner = new Map(list.flatMap((p) => p.samples.map((s) => [s.id, p] as const)));
  return measures(list)
    .map((a) => {
      const type = `<span${typeAttr(a.type, a.other)}>${esc(typeLabel(a))}</span>`;
      const own = [
        ...new Set((a.links || []).map((l) => linkText(owner.get(l.sid) ?? {}, l)).filter(Boolean)),
      ];
      const facts = [
        ['Mẫu', own.map(esc).join(', ')],
        ['Ngày đo', a.date ? fdate(a.date) : ''],
        ['Người đo hoặc nơi đo', esc(a.by)],
        ['Thiết bị', esc(a.inst)],
        ['Thông số đo', nl(a.params || '')],
        ['Tệp gốc', (a.files || []).map((f) => esc(f.name)).join(', ')],
      ].filter(([, v]) => v);
      let h =
        `<h4>${type}${a.title ? ` · <span translate="no">${esc(a.title)}</span>` : ''}</h4>` +
        (facts.length
          ? '<table class="rp-tb rp-mk"><tbody>' +
            facts
              .map(([k, v]) => `<tr><th scope="row">${k}</th><td translate="no">${v}</td></tr>`)
              .join('') +
            '</tbody></table>'
          : '');
      const name = (file: string) => `${type} · <span translate="no">${esc(file)}</span>`;
      for (const f of a.files || []) {
        const spec = SPECTRUM_FILE.test(f.name) && loaded(f.id);
        if (spec) {
          const [xLabel, yLabel, reverseX] = LABELS[a.type] || ['x', 'Cường độ', false];
          const peaks = findPeaks(spec);
          h += fig(
            name(f.name),
            plotSvg([{ name: f.name, color: SERIES_COLORS[0], spec }], {
              xLabel,
              yLabel,
              reverseX,
              normalize: false,
              peaks,
              height: 300,
            }),
            'rp-ms',
          );
          if (peaks.length)
            h += `<p class="rp-nt"><b>Vị trí đỉnh</b> <span>${esc(xLabel)}</span>: ${peaks.map((p) => esc(axisLabel(p.x))).join('; ')}</p>`;
        } else if (isImage(f.name) && XO.img)
          h += fig(
            name(f.name),
            `<img src="${esc(fileUrl(f.id, true))}" alt="${esc(f.name)}">`,
            'rp-ms',
          );
      }
      return h + (a.note ? '<p>' + nl(a.note) + '</p>' : '');
    })
    .join('');
}
