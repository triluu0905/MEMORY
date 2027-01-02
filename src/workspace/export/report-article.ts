/* Report template "Bài báo khoa học", in the order the lab asked for: title, team, manager, start, keywords, abstract,
   procedure, materials and equipment, results and discussion, timeline. Tables and figures are numbered as they come. */
import { codeOf } from '../core/tree';
import { esc, fdate, fmt, today } from '../core/util';
import { nl, periodOf } from './report-common';
import { head } from './report-header';
import { measuresHTML } from './report-measures';
import { bossOf, keywordsOf, startOf, teamOf } from './report-project';
import { mainTable } from './report-results';
import { materialsHTML, procedureHTML, timelineHTML } from './report-sections';
import { stepAppendix, stepPhotos } from './report-steps';
import {
  facts,
  goalOf,
  meanSd,
  pinnedNotes,
  projectCharts,
  sampleResults,
  setup,
  shown,
  statsTable,
  yieldFigure,
} from './report-parts';
import { XO } from './report-state';
import type { Project } from '../../lib/workspace-types';

/** What the writer typed, or two sentences made from the numbers. */
function abstract(list: Project[], f: ReturnType<typeof facts>): string {
  const typed = (XO.abs || '').trim(),
    // The purpose kept in the project is not added to a text the writer finished.
    goal = typed ? (XO.goal || '').trim() : goalOf(list);
  const before = goal ? nl(goal) + '</p><p>' : '';
  if (typed) return before + nl(typed);
  const out: string[] = [];
  const period = periodOf(list);
  if (shown('count') && f.rows.length)
    out.push(
      period !== '—' && shown('period')
        ? `Khảo sát gồm ${f.rows.length} mẫu, thực hiện trong thời gian ${period}.`
        : `Khảo sát gồm ${f.rows.length} mẫu.`,
    );
  if (shown('avg') && f.yields) {
    out.push(`Hiệu suất trung bình đạt ${meanSd(f.yields)} (n = ${f.yields.n}).`);
    if (f.ranked.length > 1)
      out.push(
        `Hiệu suất cao nhất là ${fmt(f.ranked[0].y, 1)} % ở mẫu ${esc(f.ranked[0].s.code)}.`,
      );
  }
  if (!out.length) return goal ? nl(goal) : '';
  return before + out.map((t) => '<span>' + t + '</span>').join(' ');
}

export function articleHTML(list: Project[]): string {
  const root = list[0],
    lab = head(),
    f = facts(list);
  let section = 0,
    table = 0,
    figure = 0;
  const h2 = (title: string) => `<h2><em>${++section}.</em> <span>${title}</span></h2>`;
  const part = (title: string, body: string) => (body ? h2(title) + body : '');
  const tab = (title: string, body: string) =>
    `<div class="rp-ft"><p class="rp-cap"><b><span>Bảng</span> ${++table}.</b> <span>${title}</span></p>${body}</div>`;
  const fig = (title: string, body: string, kind = 'rp-fg') =>
    `<figure class="${kind}">${body}<figcaption class="rp-cap"><b><span>Hình</span> ${++figure}.</b> ${title}</figcaption></figure>`;
  // A table of photos may run over a page, so it is not kept in one piece as a figure is.
  const pics = (title: string, body: string) =>
    `<div class="rp-ft"><p class="rp-cap"><b><span>Hình</span> ${++figure}.</b> ${title}</p>${body}</div>`;

  const place = shown('lab')
    ? [lab.name, lab.parent, lab.address].map((t) => t.trim()).filter(Boolean)
    : [];
  let h =
    '<div class="rp-jr"><b>Báo cáo nghiên cứu</b><span>' +
    codeOf(root) +
    '</span>' +
    (shown('date') ? '<span>' + fdate(today()) + '</span>' : '') +
    '</div><h1>' +
    esc(root.name) +
    '</h1>';
  if (XO.info && shown('author')) {
    const group = XO.group.trim();
    if (group) h += '<p class="rp-au" translate="no">' + esc(group) + '</p>';
    h += `<p class="rp-au${group ? ' rp-mb' : ''}" translate="no">${teamOf(list).map(esc).join(', ')}</p>`;
  }
  if (place.length) h += '<p class="rp-af" translate="no">' + place.map(esc).join(', ') + '</p>';
  if (XO.info) {
    const start = startOf(list);
    const meta = [
      ['Người quản lý', esc(bossOf(list))],
      ['Ngày bắt đầu dự án', start ? fdate(start) : ''],
    ].filter(([, v]) => v);
    if (meta.length)
      h +=
        '<p class="rp-me">' +
        meta.map(([k, v]) => `<span><em>${k}</em>: <b translate="no">${v}</b></span>`).join('') +
        '</p>';
    const words = keywordsOf(list).map(esc),
      abs = abstract(list, f);
    if (words.length || abs)
      h +=
        '<div class="rp-ab">' +
        (words.length
          ? '<p><b>Từ khóa:</b> <span translate="no">' + words.join('; ') + '</span></p>'
          : '') +
        (abs ? '<b>Tóm tắt nghiên cứu</b><p>' + abs + '</p>' : '') +
        '</div>';
  }

  h += part('Quy trình', procedureHTML(list));
  h += part('Nguyên liệu và thiết bị', materialsHTML(list, tab, fig));

  let results = '';
  if (f.rows.length)
    results +=
      tab(
        'Điều kiện và kết quả của từng mẫu',
        mainTable(list, f.many, setup(f.rows), sampleResults),
      ) +
      pinnedNotes(list) +
      stepPhotos(list, pics);
  results += measuresHTML(list, fig);
  if (XO.charts)
    for (const c of projectCharts(list))
      results +=
        fig(esc(c.name), c.svg, 'rp-ms') +
        (c.result ? '<div class="rp-cr">' + c.result + '</div>' : '');
  if (XO.yield && f.yields) results += fig('<span>Hiệu suất theo mẫu</span>', yieldFigure(f));
  const st = statsTable(list);
  if (st)
    results += tab(
      'Thống kê kết quả trên các mẫu',
      st +
        '<p class="rp-nt">SD: độ lệch chuẩn mẫu (n − 1). RSD: độ lệch chuẩn tương đối. Mỗi mẫu tính một lần, theo giá trị ghi sau cùng.</p>',
    );
  h += part('Kết quả và thảo luận', results && results + discussion());
  h += part('Tiến độ', f.rows.length ? tab('Thời gian thực hiện', timelineHTML(list)) : '');

  const refs = (XO.refs || '')
    .split('\n')
    .map((t: string) => t.trim().replace(/^(\[\d+\]|\(\d+\)|\d+[.)])\s+/, ''))
    .filter(Boolean);
  if (refs.length)
    h +=
      '<h2>Tài liệu tham khảo</h2><ol class="rp-rf" translate="no">' +
      refs.map((t: string) => '<li>' + esc(t) + '</li>').join('') +
      '</ol>';
  return h + stepAppendix(list);
}

/** What the writer concludes, as the last part of the results. */
function discussion(): string {
  const text = (XO.concl || '').trim();
  return text ? '<h4>Nhận xét và kết luận</h4><p>' + nl(text) + '</p>' : '';
}
