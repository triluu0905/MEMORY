/* Appendix of the two report templates, grouped by procedure step. Each step has one table with what was recorded
   and, when there are photos, a second one with the photos of each sample. */
import { codeOf } from '../core/tree';
import { esc, fdate } from '../core/util';
import { fieldLinesHtml, trialStepOf } from '../../lib/field-export';
import { isPresent } from '../../lib/trial-progress';
import { concTxt, condTxt, nl, resTxt } from './report';
import { XO } from './report-state';
import type { Project, Sample, TrialStep } from '../../lib/workspace-types';

type Entry = { s: Sample; st: TrialStep };

const table = (kind: string, heads: string[], rows: string[][]) =>
  `<table class="rp-tb ${kind}"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>` +
  rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('') +
  '</tbody></table>';

/** What was recorded at one step. A column that no sample fills is left out. */
function infoTable(p: Project, index: number, title: string, entries: Entry[]): string {
  const cols: [string, (e: Entry) => string][] = [
    ['Mã mẫu', ({ s }) => `<b>${esc(s.code)}</b>`],
    ['Ngày', ({ s }) => (s.date ? fdate(s.date) : '')],
    [
      'Quy trình',
      // The step's own title is already the heading.
      ({ st }) =>
        [
          st.procText.trim() === title ? '' : nl(st.procText.trim()),
          st.procFile ? esc(st.procFile.name) : '',
        ]
          .filter(Boolean)
          .join('<br>'),
    ],
    [
      'Hóa chất · Định lượng',
      ({ st }) =>
        st.chems
          .filter((c) => c.name)
          .map((c) => esc(c.name) + (c.amount ? ` · <b>${esc(c.amount)} ${esc(c.unit)}</b>` : ''))
          .join('<br>'),
    ],
    ['Nồng độ', ({ st }) => concTxt(st).map(esc).join('<br>')],
    ['Điều kiện', ({ st }) => condTxt(st).map(esc).join('<br>')],
    [
      'Kết quả',
      ({ s, st }) =>
        resTxt(st)
          .map(esc)
          .concat(fieldLinesHtml(trialStepOf(p, s, index), st, esc))
          .join('<br>'),
    ],
    ['Ghi chú', ({ st }) => nl(st.note)],
  ];
  const used = cols.filter(([, cell]) => entries.some((e) => cell(e)));
  return table(
    'rp-st',
    used.map(([head]) => head),
    entries.map((e) => used.map(([, cell]) => cell(e))),
  );
}

function photoTable(entries: Entry[]): string {
  const rows = entries
    .map(({ s, st }) => ({ s, photos: st.images.filter((im) => im.src) }))
    .filter((r) => r.photos.length);
  if (!rows.length) return '';
  return table(
    'rp-st rp-ph',
    ['Mã mẫu', 'Hình ảnh'],
    rows.map(({ s, photos }) => [
      `<b>${esc(s.code)}</b>`,
      '<div>' +
        photos
          .map(
            (im) =>
              `<figure><img src="${esc(im.src)}" alt=""><figcaption>${esc(im.name)}</figcaption></figure>`,
          )
          .join('') +
        '</div>',
    ]),
  );
}

export function stepAppendix(list: Project[]): string {
  const filled = list.filter((p) => p.samples.length);
  if (!XO.table || !filled.length) return '';
  let h = '<h2 class="rp-ap">Phụ lục · Bảng thí nghiệm chi tiết</h2>';
  for (const p of filled) {
    h += `<h3 class="rp-p">${codeOf(p)} · ${esc(p.name)}</h3>`;
    const used = [...new Set(p.samples.map((s) => s.processId))];
    for (const id of used) {
      const process = p.processes.find((pr) => pr.id === id);
      const samples = p.samples.filter((s) => s.processId === id);
      if (used.length > 1 && process) h += `<p class="rp-pr">${esc(process.name)}</p>`;
      const count = Math.max(...samples.map((s) => s.steps.length));
      for (let i = 0; i < count; i++) {
        const entries = samples
          .filter((s) => isPresent(s.steps[i]))
          .map((s) => ({ s, st: s.steps[i] }));
        if (!entries.length) continue;
        const title = (process?.steps[i]?.title || '').trim();
        h +=
          `<h4><span>Bước ${i + 1}</span>${title ? '. ' + esc(title) : ''}</h4>` +
          infoTable(p, i, title, entries) +
          (XO.img ? photoTable(entries) : '');
      }
    }
  }
  return h;
}
