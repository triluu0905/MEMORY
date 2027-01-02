/* Appendix of the two report templates, grouped by procedure step. Each step has one table with what was recorded
   and, when there are photos, a second one with the photos of each sample. */
import { codeOf } from '../core/tree';
import { esc, fdate } from '../core/util';
import { fieldLinesHtml, trialStepOf } from '../../lib/field-export';
import { isPresent } from '../../lib/trial-progress';
import { concTxt, condTxt, nl, resTxt } from './report';
import { isMaterial } from './report-project';
import { XO } from './report-state';
import type { Project, Sample, TrialStep } from '../../lib/workspace-types';

type Entry = { s: Sample; st: TrialStep };
/** An attached document has no picture to show; it is listed by name. */
export const isPhoto = (im: { src?: string; name?: string }): boolean =>
  !!im.src && !/\.(pdf|csv|xlsx?|docx?|txt)$/i.test(im.name || '');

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
    [
      'Tệp đính kèm',
      ({ st }) =>
        st.images
          .filter((im) => !isPhoto(im) && im.name)
          .map((im) => esc(im.name))
          .join('<br>'),
    ],
    ['Ghi chú', ({ st }) => nl(st.note)],
    // Only what is still open is worth a column.
    ['Trạng thái', ({ st }) => (st.done ? '' : 'Chưa xong')],
  ];
  const used = cols.filter(([, cell]) => entries.some((e) => cell(e)));
  return table(
    'rp-st',
    used.map(([head]) => head),
    entries.map((e) => used.map(([, cell]) => cell(e))),
  );
}

/** Photos in boxes of one size, four to a row. */
export const photoCells = (photos: { src: string; name: string }[]): string =>
  '<div class="rp-im">' +
  photos
    .map(
      (im) =>
        `<figure><img src="${esc(im.src)}" alt=""><figcaption translate="no">${esc(im.name)}</figcaption></figure>`,
    )
    .join('') +
  '</div>';

/** The photos of each sample at one step, without those shown as materials. */
function photoTable(entries: Entry[]): string {
  const rows = entries
    .map(({ s, st }) => ({ s, photos: st.images.filter((im) => isPhoto(im) && !isMaterial(im)) }))
    .filter((r) => r.photos.length);
  return rows.length
    ? table(
        'rp-st rp-ph',
        ['Mã mẫu', 'Hình ảnh'],
        rows.map(({ s, photos }) => [`<b>${esc(s.code)}</b>`, photoCells(photos)]),
      )
    : '';
}

/** The chosen samples by procedure step. A step that no sample reached is left out. */
export function groups(list: Project[]) {
  return list.flatMap((p) =>
    [...new Set(p.samples.map((s) => s.processId))].flatMap((id) => {
      const process = p.processes.find((pr) => pr.id === id);
      const samples = p.samples.filter((s) => s.processId === id);
      const count = Math.max(0, ...samples.map((s) => s.steps.length));
      return Array.from({ length: count }, (_, index) => ({
        p,
        process,
        index,
        title: (process?.steps[index]?.title || '').trim(),
        entries: samples
          .filter((s) => isPresent(s.steps[index]))
          .map((s): Entry => ({ s, st: s.steps[index] })),
      })).filter((g) => g.entries.length);
    }),
  );
}
type Group = ReturnType<typeof groups>[number];
const stepName = (g: Group) =>
  `<span>Bước ${g.index + 1}</span>${g.title ? '. ' + esc(g.title) : ''}`;

/** The photos of the samples, one table for each step that has some. */
export const stepPhotos = (
  list: Project[],
  cap: (title: string, body: string) => string,
): string =>
  XO.img
    ? groups(list)
        .map((g) => [g, photoTable(g.entries)] as const)
        .filter(([, body]) => body)
        .map(([g, body]) => cap('<span>Hình ảnh mẫu</span> · ' + stepName(g), body))
        .join('')
    : '';

/** `photos` is off when the report shows them in its results. */
export function stepAppendix(list: Project[], photos = true): string {
  const all = groups(list);
  if (!XO.table || !all.length) return '';
  let h = '<h2 class="rp-ap">Phụ lục · Bảng thí nghiệm chi tiết</h2>';
  all.forEach((g, i) => {
    const before = all[i - 1];
    if (before?.p !== g.p) h += `<h3 class="rp-p">${codeOf(g.p)} · ${esc(g.p.name)}</h3>`;
    const many = all.some((x) => x.p === g.p && x.process !== g.process);
    if (many && g.process && (before?.p !== g.p || before.process !== g.process))
      h += `<p class="rp-pr">${esc(g.process.name)}</p>`;
    h +=
      `<h4>${stepName(g)}</h4>` +
      infoTable(g.p, g.index, g.title, g.entries) +
      (photos && XO.img ? photoTable(g.entries) : '');
  });
  return h;
}
