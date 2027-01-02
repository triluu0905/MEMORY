/* Sections the two report templates share: procedure, materials and equipment, timeline. */
import { buildScene, flowIsEmpty, flowReadable } from '../../flowchart/layout';
import { renderScene } from '../../flowchart/render';
import { measure } from '../../flowchart/view-dom';
import { dayOf, range, resultDates, stepDates } from '../../lib/report-timeline';
import { assigneesOf } from '../../lib/task-status';
import { esc, fdate } from '../core/util';
import { ownerName } from '../project/process';
import { chemRows, chemTable, nl } from './report-common';
import { measures } from './report-measures';
import { equipmentOf, materialPhotos, materialsOf, usedProcesses } from './report-project';
import { XO } from './report-state';
import { groups, photoCells } from './report-steps';
import type { Process, Project } from '../../lib/workspace-types';

const LABELS = {
  yes: '',
  no: '',
  step: '',
  decision: '',
  product: '',
  start: '',
  to: '',
  empty: '',
};

function flowHTML(flow: unknown): string {
  if (!flowReadable(flow) || flowIsEmpty(flow)) return '';
  const svg = renderScene(buildScene(flow, LABELS, measure));
  // Natural size at most, so a short chart does not grow to the page width.
  svg.setAttribute('style', `max-width:${svg.getAttribute('width')}px`);
  return `<div class="rp-fl" translate="no">${svg.outerHTML}</div>`;
}

/** The whole procedure at a glance: the user's own flowchart, or its steps in a row when none is drawn. */
function overview(pr: Process): string {
  const note = (pr.note || '').trim();
  let h = note ? '<p>' + nl(note) + '</p>' : '';
  const drawn = flowHTML(pr.flow);
  if (drawn) return h + drawn;
  const steps = pr.steps.filter((st) => st.title.trim());
  if (steps.length > 1)
    h +=
      '<ol class="rp-ov" translate="no">' +
      steps.map((st) => '<li>' + esc(st.title.trim()) + '</li>').join('') +
      '</ol>';
  return h;
}

export function procedureHTML(list: Project[]): string {
  const used = usedProcesses(list);
  const flows = list
    .flatMap((p) => p.flows)
    .map((f) => [f.name, flowHTML(f.flow)])
    .filter(([, svg]) => svg)
    .map(([name, svg]) => `<h4 translate="no">${esc(name)}</h4>${svg}`);
  return used
    .map((pr) => {
      const steps = pr.steps.filter((st) => st.title.trim() || (st.detail || '').trim());
      const body = overview(pr);
      if (!steps.length && !body) return '';
      const detail = steps.some((st) => (st.detail || '').trim());
      return (
        // The name every project starts with says nothing on its own.
        (used.length > 1 || pr.name !== 'Quy trình chung'
          ? `<p class="rp-pr">${esc(pr.name)}</p>`
          : '') +
        (body ? '<h4>Quy trình tổng quát</h4>' + body : '') +
        (detail || !body
          ? '<h4>Các bước thực hiện</h4><ol class="rp-dt">' +
            steps
              .map((st) => {
                const title = st.title.trim(),
                  text = (st.detail || '').trim();
                return `<li>${title ? `<b>${esc(title)}</b>` : ''}${title && text ? '. ' : ''}${nl(text)}</li>`;
              })
              .join('') +
            '</ol>'
          : '')
      );
    })
    .concat(flows)
    .join('');
}

type Cap = (title: string, body: string) => string;
export function materialsHTML(list: Project[], tab: Cap, fig: Cap): string {
  const equipment = equipmentOf(list),
    chems = XO.chem ? chemRows(list) : [],
    mats = materialsOf(list),
    photos = XO.img ? materialPhotos(list) : [];
  let h = '';
  if (equipment.length)
    h += tab(
      'Thiết bị sử dụng',
      '<table class="rp-tb"><thead><tr><th>Thiết bị</th><th>Dùng cho</th></tr></thead><tbody>' +
        equipment
          .map((e) => `<tr><td translate="no">${esc(e.name)}</td><td>${esc(e.use)}</td></tr>`)
          .join('') +
        '</tbody></table>',
    );
  if (chems.length) h += tab('Hóa chất sử dụng', chemTable(chems));
  if (mats.length)
    h += `<p><b>Nguyên liệu sử dụng:</b> <span translate="no">${mats.map(esc).join('; ')}</span></p>`;
  if (photos.length)
    h += fig('<span>Nguyên liệu sử dụng</span>', photoCells(photos.map((x) => x.im)));
  return h;
}

const span = (r: ReturnType<typeof range>) =>
  !r ? '—' : r.from === r.to ? fdate(r.from) : fdate(r.from) + ' – ' + fdate(r.to);

/** When each step ran, when results came in and when the project was closed. */
export function timelineHTML(list: Project[]): string {
  const rows = groups(list);
  const many = new Set(rows.map((g) => g.process?.id)).size > 1;
  const results = resultDates(
    list.flatMap((p) => p.samples),
    measures(list).map((a) => a.date),
  );
  const planOf = (g: (typeof rows)[number]) => g.process?.steps[g.index];
  const names = (g: (typeof rows)[number]) =>
    assigneesOf(planOf(g) ?? {})
      .map(ownerName)
      .filter(Boolean)
      .join(', ');
  // These two columns appear only when a step has a person or a deadline.
  const who = rows.some(names),
    due = rows.some((g) => planOf(g)?.due),
    wide = 3 + Number(who) + Number(due);
  const root = list[0],
    closed = dayOf(root.finished);
  const end =
    root.status !== 'done'
      ? 'Chưa hoàn thành'
      : closed
        ? fdate(closed)
        : 'Đã hoàn thành, chưa ghi ngày';
  return (
    '<table class="rp-tb"><thead><tr><th>Bước</th>' +
    (who ? '<th>Người phụ trách</th>' : '') +
    '<th>Ngày thực hiện</th>' +
    (due ? '<th>Hạn chót</th>' : '') +
    '<th>Ngày hoàn thành</th><th>Tiến độ</th></tr></thead><tbody>' +
    rows
      .map((g) => {
        const d = stepDates(
          g.entries.map((e) => e.s),
          g.index,
        );
        return (
          `<tr><td>${g.index + 1}. <span translate="no">${esc(g.title)}${many && g.process ? ' (' + esc(g.process.name) + ')' : ''}</span></td>` +
          (who ? `<td translate="no">${esc(names(g)) || '—'}</td>` : '') +
          `<td>${span(d.run)}</td>` +
          (due ? `<td>${planOf(g)?.due ? fdate(planOf(g)!.due!) : '—'}</td>` : '') +
          `<td>${d.finished ? fdate(d.finished) : '—'}</td><td>${d.done}/${d.total}</td></tr>`
        );
      })
      .join('') +
    `<tr class="rp-ms1"><th scope="row">Ngày cho ra kết quả</th><td colspan="${wide}">${span(results)}</td></tr>` +
    `<tr class="rp-ms1"><th scope="row">Ngày hoàn thiện dự án</th><td colspan="${wide}">${end}</td></tr></tbody></table>`
  );
}
