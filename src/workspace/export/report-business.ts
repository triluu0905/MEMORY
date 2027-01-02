/* Report template "Thống kê số liệu": key figures first, then the yield chart, statistics, ranking, progress, use. */
import { codeOf } from '../core/tree';
import { esc, fdate, fmt, today } from '../core/util';
import { reportHeadBlock } from '../../lib/lab-catalog';
import { trialProgress } from '../../lib/trial-progress';
import { nl, periodOf, signature } from './report';
import { head } from './report-header';
import { measuresHTML } from './report-measures';
import { bossOf, startOf, teamOf } from './report-project';
import { materialsHTML, procedureHTML, timelineHTML } from './report-sections';
import { stepAppendix } from './report-steps';
import {
  dec,
  facts,
  goalOf,
  meanSd,
  pct,
  pinnedNotes,
  projectCharts,
  setup,
  shown,
  statsTable,
  yieldFigure,
} from './report-parts';
import { XO } from './report-state';
import type { Project } from '../../lib/workspace-types';

type Facts = ReturnType<typeof facts>;
const share = (p: { done: number; total: number }) => (p.total ? (p.done / p.total) * 100 : 0);

function kpis(f: Facts): string {
  const best = f.ranked[0];
  const cells: [string, string, string, string][] = [
    ['count', 'Số mẫu', String(f.rows.length), `<span>Có hiệu suất:</span> ${f.measured.length}`],
    [
      '',
      'Bước đã hoàn thành',
      fmt(share(f.steps), 0) + ' %',
      `${f.steps.done}/${f.steps.total} <span>bước</span>`,
    ],
    [
      'avg',
      'Hiệu suất trung bình',
      f.yields ? pct(f.yields.mean) : '—',
      f.yields?.sd != null ? 'SD ' + fmt(f.yields.sd, 1) : '',
    ],
    ['', 'Hiệu suất cao nhất', best ? pct(best.y) : '—', best ? esc(best.s.code) : ''],
  ];
  return (
    '<div class="rp-kp">' +
    cells
      .filter(([key]) => shown(key))
      .map(
        ([, label, value, note]) =>
          `<div><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`,
      )
      .join('') +
    '</div>'
  );
}

/** Facts worth acting on. Each line appears only when the data has it. */
function highlights(f: Facts): string {
  const out: string[] = [];
  const low = f.ranked[f.ranked.length - 1],
    missing = f.rows.length - f.measured.length,
    open = f.steps.total - f.steps.done;
  if (f.yields && f.ranked.length > 1) {
    if (shown('avg')) out.push(`Hiệu suất trung bình đạt ${meanSd(f.yields)} (n = ${f.yields.n}).`);
    out.push(
      `Hiệu suất cao nhất là ${fmt(f.ranked[0].y, 1)} % ở mẫu ${esc(f.ranked[0].s.code)}.`,
      `Hiệu suất thấp nhất là ${fmt(low.y, 1)} % ở mẫu ${esc(low.s.code)}.`,
    );
  }
  if (missing) out.push(`Số mẫu chưa có hiệu suất: ${missing}.`);
  if (open) out.push(`Số bước chưa hoàn thành: ${open}.`);
  return out.length
    ? '<h2>Điểm chính</h2><ul class="rp-hl">' + out.map((t) => `<li>${t}</li>`).join('') + '</ul>'
    : '';
}

/** Samples from the highest yield down; those without one come last. */
function ranking(f: Facts): string {
  const rows = [...f.ranked, ...f.rows.filter((r) => r.y == null)];
  const mean = f.yields?.mean,
    cond = setup(f.rows);
  return (
    '<table class="rp-tb rp-rk"><thead><tr><th>Mã mẫu</th>' +
    (f.many ? '<th>Dự án</th>' : '') +
    '<th>Điều kiện</th><th>Tiến độ</th><th>Hiệu suất</th><th>So với trung bình</th></tr></thead><tbody>' +
    rows
      .map((r) => {
        const p = trialProgress([r.s]);
        // Rounded first, so the sign always agrees with the number beside it.
        const d = r.y == null || mean == null ? null : +fmt(r.y - mean, 1);
        return (
          '<tr><td><b>' +
          esc(r.s.code) +
          '</b></td>' +
          (f.many ? '<td>' + codeOf(r.p) + '</td>' : '') +
          '<td>' +
          cond(r.s) +
          '</td><td>' +
          p.done +
          '/' +
          p.total +
          '</td><td>' +
          (r.y == null ? '—' : dec(r.y, 1) + ' %') +
          '</td><td' +
          (d ? ' class="' + (d > 0 ? 'rp-up' : 'rp-dn') + '"' : '') +
          '>' +
          (d == null ? '—' : (d > 0 ? '+' : d < 0 ? '−' : '') + dec(Math.abs(d), 1)) +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}

function progress(list: Project[], many: boolean): string {
  const rows = list.flatMap((p) =>
    p.processes.map((pr) => {
      const samples = p.samples.filter((s) => s.processId === pr.id);
      return { p, pr, n: samples.length, done: trialProgress(samples) };
    }),
  );
  return rows
    .filter((r) => r.done.total)
    .map((r) => {
      const v = share(r.done);
      return (
        '<div><span>' +
        (many ? codeOf(r.p) + ' · ' : '') +
        esc(r.pr.name) +
        `</span><i><b style="width:${v}%"></b></i><strong>${fmt(v, 0)} %</strong><small>${r.done.done}/${r.done.total} <span>bước</span></small></div>`
      );
    })
    .join('');
}

export function businessHTML(list: Project[]): string {
  const root = list[0],
    f = facts(list),
    goal = goalOf(list),
    start = startOf(list),
    cap = (title: string, body: string) =>
      `<div class="rp-ft"><p class="rp-cap"><b>${title}</b></p>${body}</div>`,
    fig = (title: string, body: string, kind = 'rp-fg') =>
      `<figure class="${kind}">${body}<figcaption class="rp-cap">${title}</figcaption></figure>`;
  let h =
    '<div class="rp-h"><div>' +
    reportHeadBlock(head(), shown('lab')) +
    '</div>' +
    (shown('date') ? '<div class="rp-d"><span>Ngày lập</span> ' + fdate(today()) + '</div>' : '') +
    '</div><div class="rp-t"><span>' +
    codeOf(root) +
    '</span><h1>' +
    esc(root.name) +
    '</h1></div>';
  if (XO.info) {
    const meta = [
      [
        'author',
        'Nhóm thực hiện',
        [XO.group.trim(), teamOf(list).join(', ')].filter(Boolean).map(esc).join(': '),
      ],
      ['', 'Người quản lý', esc(bossOf(list))],
      ['', 'Ngày bắt đầu dự án', start ? fdate(start) : ''],
      ['period', 'Thời gian thí nghiệm', periodOf(list)],
    ].filter(([key, , value]) => value && shown(key));
    if (meta.length)
      h +=
        '<p class="rp-mt">' +
        meta.map(([, l, v]) => `<span><em>${l}</em> <b translate="no">${v}</b></span>`).join('') +
        '</p>';
    h += kpis(f);
  }
  h += highlights(f);
  if (goal) h += '<h2>Mục tiêu</h2><div>' + nl(goal) + '</div>';
  if (XO.yield && f.yields)
    h += '<h2>Hiệu suất theo mẫu</h2><figure class="rp-fg">' + yieldFigure(f, true) + '</figure>';
  const st = statsTable(list);
  if (st)
    h +=
      '<h2>Thống kê kết quả</h2>' +
      st +
      '<p class="rp-nt">SD: độ lệch chuẩn mẫu (n − 1). RSD: độ lệch chuẩn tương đối. Mỗi mẫu tính một lần, theo giá trị ghi sau cùng.</p>';
  if (f.rows.length)
    h +=
      '<h2>Xếp hạng mẫu</h2>' +
      ranking(f) +
      '<p class="rp-nt">Chênh lệch với trung bình tính bằng điểm phần trăm.</p>';
  h += pinnedNotes(list);
  const pr = progress(list, f.many);
  if (pr) h += '<h2>Tiến độ theo quy trình</h2><div class="rp-pg">' + pr + '</div>';
  if (f.rows.length) h += '<h2>Thời gian thực hiện</h2>' + timelineHTML(list);
  const how = procedureHTML(list),
    used = materialsHTML(list, cap, fig),
    meas = measuresHTML(list, fig);
  if (how) h += '<h2>Quy trình</h2>' + how;
  if (used) h += '<h2>Nguyên liệu và thiết bị</h2>' + used;
  if (meas) h += '<h2>Kết quả phép đo</h2>' + meas;
  const cs = XO.charts ? projectCharts(list) : [];
  if (cs.length)
    h +=
      '<h2>Biểu đồ</h2>' +
      cs
        .map(
          (c) => '<div class="rp-c">' + c.svg + '<div class="rp-cr">' + c.result + '</div></div>',
        )
        .join('');
  if ((XO.concl || '').trim())
    h += '<h2>Nhận xét và kết luận</h2><div>' + nl(XO.concl.trim()) + '</div>';
  return h + signature() + stepAppendix(list);
}
