/* Report template "Bài báo khoa học": title, authors, abstract, then introduction, experimental, results and
   discussion, conclusion, references. Tables are captioned above, figures below, both numbered as they come. */
import { codeOf } from '../core/tree';
import { esc, fdate, fmt, today } from '../core/util';
import { appendix, chemRows, chemTable, nl, periodOf } from './report';
import { head } from './report-header';
import { mainTable } from './report-results';
import {
  facts,
  goalOf,
  meanSd,
  projectCharts,
  setup,
  shown,
  statsTable,
  yieldFigure,
} from './report-parts';
import { XO } from './report-state';
import type { Project } from '../../lib/workspace-types';

/** Steps of the procedures that the chosen samples follow. */
function procedures(list: Project[]): string {
  return list
    .flatMap((p) => p.processes.filter((pr) => p.samples.some((s) => s.processId === pr.id)))
    .map((pr) => {
      const steps = pr.steps.filter((st) => st.title.trim() || (st.detail || '').trim());
      if (!steps.length) return '';
      return (
        '<p><i>' +
        esc(pr.name) +
        '</i></p><ol>' +
        steps
          .map((st) => {
            const title = st.title.trim(),
              detail = (st.detail || '').trim();
            return (
              '<li>' +
              (title ? '<b>' + esc(title) + '</b>' : '') +
              (title && detail ? '. ' : '') +
              nl(detail) +
              '</li>'
            );
          })
          .join('') +
        '</ol>'
      );
    })
    .join('');
}

/** What the writer typed, or two sentences made from the numbers. */
function abstract(list: Project[], f: ReturnType<typeof facts>): string {
  const typed = (XO.abs || '').trim();
  if (typed) return nl(typed);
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
  return out.map((t) => '<span>' + t + '</span>').join(' ');
}

export function articleHTML(list: Project[]): string {
  const root = list[0],
    lab = head(),
    f = facts(list),
    goal = goalOf(list),
    chems = XO.chem ? chemRows(list) : [],
    steps = procedures(list);
  let section = 0,
    table = 0,
    figure = 0;
  const h2 = (title: string) => `<h2><em>${++section}.</em> <span>${title}</span></h2>`;
  const tab = (title: string, body: string) =>
    `<div class="rp-ft"><p class="rp-cap"><b><span>Bảng</span> ${++table}.</b> <span>${title}</span></p>${body}</div>`;
  const fig = (title: string, svg: string) =>
    `<figure class="rp-fg">${svg}<figcaption class="rp-cap"><b><span>Hình</span> ${++figure}.</b> ${title}</figcaption></figure>`;

  const author = shown('author') ? XO.author.trim() : '';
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
  if (XO.info && author) h += '<p class="rp-au">' + esc(author) + '</p>';
  if (place.length) h += '<p class="rp-af" translate="no">' + place.map(esc).join(', ') + '</p>';

  const abs = XO.info ? abstract(list, f) : '';
  if (abs) {
    h += '<div class="rp-ab"><b>Tóm tắt</b><p>' + abs + '</p>';
    const words = chems.slice(0, 5).map((c) => esc(c.name));
    if (words.length) h += '<p><b>Từ khóa:</b> <span>' + words.join('; ') + '</span></p>';
    h += '</div>';
  }

  const intro = goal ? h2('Giới thiệu') + '<p>' + nl(goal) + '</p>' : '';
  const method = chems.length || steps ? h2('Thực nghiệm') : '';
  // Steps go in columns with the introduction; without them the heading stays on top of its table.
  if (intro || steps) h += '<div class="rp-2c">' + intro + (steps ? method + steps : '') + '</div>';
  if (chems.length) h += (steps ? '' : method) + tab('Hóa chất sử dụng', chemTable(chems));
  if (f.rows.length) {
    h += h2('Kết quả và thảo luận');
    h += tab('Điều kiện và hiệu suất của từng mẫu', mainTable(list, f.many, setup(f.rows)));
    const st = statsTable(list);
    if (st)
      h += tab(
        'Thống kê kết quả trên các mẫu',
        st +
          '<p class="rp-nt">SD: độ lệch chuẩn mẫu (n − 1). RSD: độ lệch chuẩn tương đối. Mỗi mẫu tính một lần, theo giá trị ghi sau cùng.</p>',
      );
    if (XO.yield && f.yields)
      h += fig(
        '<span>Hiệu suất theo mẫu. Đường nét đứt là giá trị trung bình.</span>',
        yieldFigure(f),
      );
  }
  if (XO.charts) for (const c of projectCharts(list)) h += fig(esc(c.name), c.svg);

  const concl = (XO.concl || '').trim();
  const refs = (XO.refs || '')
    .split('\n')
    .map((t: string) => t.trim().replace(/^(\[\d+\]|\(\d+\)|\d+[.)])\s+/, ''))
    .filter(Boolean);
  if (concl || refs.length) h += '<div class="rp-2c">';
  if (concl) h += h2('Kết luận') + '<p>' + nl(concl) + '</p>';
  if (refs.length)
    h +=
      '<h2>Tài liệu tham khảo</h2><ol class="rp-rf" translate="no">' +
      refs.map((t: string) => '<li>' + esc(t) + '</li>').join('') +
      '</ol>';
  if (concl || refs.length) h += '</div>';
  return h + appendix(list);
}
