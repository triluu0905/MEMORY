// "Theo mẫu": the experiments table grouped by sample, read only (specs/sample-view).
// Drawing never writes workspace data. Its rows do not use `table.lab tr[data-sid]`, so the row menu,
// sample copy and paste, and grid paste of the editing table never act on it.

import { localDecimals } from '../../ui/number';
import { iconSvg } from '../../ui/icon';
import { S } from '../core/state';
import { COND } from '../core/constants';
import { esc, fdate } from '../core/util';
import { procSamples, stStyle } from './process';
import { locale } from '../../lib/i18n';
import { sampleView } from '../../lib/sample-view';
import type { Cell, Column, Group } from '../../lib/sample-view';
import type { Process, Project } from '../../lib/workspace-types';

const UNITS: Record<string, string> = {
  temp: '°C',
  time: 'min',
  pres: 'atm',
  stir: 'rpm',
  hum: '%',
};
const CONDITIONS = COND.map((c) => ({ key: c[0], label: c[1], unit: UNITS[c[0]] || '' }));

export const VIEW_MODES = [
  ['full', 'Đầy đủ', 'Hiện mọi thông tin của từng mẫu'],
  ['sum', 'Tóm tắt', 'Mỗi mẫu gọn trong một dòng, chỉ đọc'],
  ['sample', 'Theo mẫu', 'Nhóm các bước theo từng mẫu, chỉ đọc'],
];

// The choice is each person's, per project, in this browser; the other two modes are saved with the data.
const modeKey = (pid: string) => 'memory.wsview.' + ((S.user && S.user.email) || '') + '.' + pid;
const closedKey = (pid: string) => 'memory.svclosed.' + pid;

export function viewMode(p: Project): 'full' | 'sum' | 'sample' {
  try {
    if (localStorage.getItem(modeKey(p.id)) === 'sample') return 'sample';
  } catch {}
  return S.open.wsView === 'sum' ? 'sum' : 'full';
}
export function setSampleMode(pid: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(modeKey(pid), 'sample');
    else localStorage.removeItem(modeKey(pid));
  } catch {}
}

function closed(pid: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(closedKey(pid)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function toggleSample(pid: string, sid: string): void {
  const list = closed(pid);
  const next = list.includes(sid) ? list.filter((x) => x !== sid) : [...list, sid];
  try {
    localStorage.setItem(closedKey(pid), JSON.stringify(next));
  } catch {}
}

const DOT = '<span class="mut">·</span>';

function cell(col: Column, c: Cell | undefined): string {
  const cls = col.kind === 'note' ? 'svnote' : 'svnum';
  if (!c) return '<td class="' + cls + '">' + DOT + '</td>';
  const unit = col.mixed && c.u ? ' ' + c.u : '';
  if (col.kind === 'note')
    return '<td class="' + cls + '"><span class="otx">' + esc(c.v) + '</span></td>';
  const own = col.kind === 'field' ? ' translate="no"' : '';
  return '<td class="' + cls + '"' + own + '>' + esc(c.v + unit) + '</td>';
}

function head(columns: Column[]): string {
  return (
    '<thead><tr><th class="svid">Mẫu / bước</th><th>Trạng thái</th><th>Ngày</th>' +
    columns
      .map(
        (c) =>
          '<th' +
          (c.kind === 'field' ? ' translate="no"' : '') +
          '>' +
          (c.kind === 'conc' ? '<span>Nồng độ</span> ' : '') +
          '<span>' +
          esc(c.label) +
          '</span>' +
          (c.unit ? ' <em>(' + esc(c.unit) + ')</em>' : '') +
          '</th>',
      )
      .join('') +
    '</tr></thead>'
  );
}

function groupRows(g: Group, pr: Process, columns: Column[], shut: boolean): string {
  const s = g.sample;
  let h =
    '<tbody><tr class="svsum"><th scope="row" class="svid"><button type="button" data-act="svToggle" data-sample="' +
    esc(s.id) +
    '" aria-expanded="' +
    !shut +
    '">' +
    iconSvg('right', { cls: shut ? 'chev' : 'chev open' }) +
    '<b class="mono">' +
    esc(s.code) +
    '</b></button></th><td><span class="svprog' +
    (g.total && g.done === g.total ? ' all' : '') +
    '"><b>' +
    g.done +
    '/' +
    g.total +
    '</b> <span>đã xong</span></span></td><td>' +
    esc(fdate(g.date)) +
    '</td>' +
    columns.map((c) => cell(c, g.cells[c.id])).join('') +
    '</tr>';
  if (!shut)
    for (const row of g.rows) {
      const title = pr.steps[row.index]?.title || '';
      h +=
        '<tr class="svstep" style="' +
        stStyle(pr, row.index) +
        '"><th scope="row" class="svid"><span class="svn">' +
        (row.index + 1) +
        '</span> ' +
        (title ? '<span>' + esc(title) + '</span>' : '<span>Bước</span>') +
        '</th><td>' +
        (row.trial.done
          ? '<span class="svdone">Xong</span>'
          : '<span class="mut">Chưa xong</span>') +
        '</td><td>' +
        esc(fdate(row.date)) +
        '</td>' +
        columns.map((c) => cell(c, row.cells[c.id])).join('') +
        '</tr>';
    }
  return h + '</tbody>';
}

/** The table of one procedure. `style` carries the zoom and density of the editing table. */
export function sampleTable(p: Project, pr: Process, dense: boolean, zoom: number): string {
  const view = sampleView(procSamples(p, pr), CONDITIONS, pr.steps);
  if (!view.groups.length)
    return '<p class="svempty">Quy trình này chưa có mẫu. Chuyển sang chế độ Đầy đủ để thêm mẫu.</p>';
  const shut = closed(p.id);
  let h =
    '<div class="tblwrap"><table class="svt' +
    (dense ? ' dense' : '') +
    '"' +
    (zoom !== 100 ? ' style="zoom:' + zoom / 100 + '"' : '') +
    '>' +
    head(view.columns) +
    view.groups.map((g) => groupRows(g, pr, view.columns, shut.includes(g.sample.id))).join('');
  const avg = view.average;
  if (avg) {
    const format = (n: number) => localDecimals(n, locale());
    h +=
      '<tfoot><tr><th scope="row" class="svid"><span>Trung bình</span> <span class="mono">' +
      esc(avg.codes.join(', ')) +
      '</span></th><td colspan="2">' +
      (avg.excluded.length
        ? '<span>Chưa tính:</span> <span class="mono">' + esc(avg.excluded.join(', ')) + '</span>'
        : '') +
      '</td>' +
      view.columns
        .map(
          (c) =>
            '<td class="svnum">' +
            (c.id in avg.values ? format(avg.values[c.id]) : '') +
            (avg.notNumber[c.id]
              ? '<div class="mut"><span>Chưa tính:</span> <span class="mono">' +
                esc(avg.notNumber[c.id].join(', ')) +
                '</span></div>'
              : '') +
            '</td>',
        )
        .join('') +
      '</tr></tfoot>';
  }
  return h + '</table></div>';
}
