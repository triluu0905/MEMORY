import { codeOf, finalYield } from '../core/tree';
import { esc, fdate, fmt } from '../core/util';
import { condTxt } from './report-common';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import type { Project } from '../../lib/workspace-types';

/** One line per step that has conditions, numbered when the sample has several steps. */
function sampleCond(s: Project['samples'][number]) {
  var many = s.steps.filter(isPresent).length > 1;
  return (
    s.steps
      .map(function (st, i) {
        var c = isPresent(st) ? condTxt(st) : [];
        if (!c.length) return '';
        var parts = c.map(function (t) {
          return '<span>' + esc(t) + '</span>';
        });
        return '<div>' + (many ? '<b>' + (i + 1) + '.</b> ' : '') + parts.join(' · ') + '</div>';
      })
      .join('') || '—'
  );
}
/** Main results. A column in which no sample has a value is left out. */
function mainTable(
  list: Project[],
  many: boolean,
  cond = sampleCond,
  results?: (p: Project, s: Project['samples'][number]) => string,
) {
  var rows = list.flatMap((p) => p.samples.map((s) => ({ p: p, s: s, y: finalYield(s) })));
  var cols: { head: string; cls: string; cell: (r: (typeof rows)[number]) => string }[] = [
    { head: 'Mã mẫu', cls: 'c', cell: (r) => '<b>' + esc(r.s.code) + '</b>' },
    ...(many ? [{ head: 'Dự án', cls: 'c', cell: (r: (typeof rows)[number]) => codeOf(r.p) }] : []),
    { head: 'Ngày', cls: 'c', cell: (r) => fdate(r.s.date) },
    { head: 'Số bước', cls: 'c', cell: (r) => String(trialProgress([r.s]).total) },
    { head: 'Điều kiện', cls: '', cell: (r) => cond(r.s) },
    ...(results
      ? [{ head: 'Kết quả', cls: '', cell: (r: (typeof rows)[number]) => results(r.p, r.s) }]
      : []),
    { head: 'Hiệu suất', cls: 'c', cell: (r) => (r.y != null ? fmt(r.y, 1) + ' %' : '—') },
  ];
  var shown = cols.filter((c) => rows.some((r) => !['', '—'].includes(c.cell(r))));
  return (
    '<table class="rp-tb rp-sm"><thead><tr>' +
    shown.map((c) => '<th>' + c.head + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr>' +
          shown
            .map((c) => '<td' + (c.cls ? ' class="' + c.cls + '"' : '') + '>' + c.cell(r) + '</td>')
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}

export { mainTable, sampleCond };
