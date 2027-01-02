/* What the two report templates (report.ts, report-article.ts) and their sections share. Imports no report screen. */
import { resultText } from '../../lib/result-fields';
import { isPresent } from '../../lib/trial-progress';
import { COND } from '../core/constants';
import { esc, fdate, fmt, num } from '../core/util';
import { XO } from './report-state';
import type { Project, TrialStep } from '../../lib/workspace-types';

function condTxt(st: TrialStep) {
  var c = st.cond || {},
    a: string[] = [];
  COND.forEach(function (k) {
    var v = k[0] === 'pH' ? c.pH : c[k[0]] && c[k[0]].v;
    if (v !== undefined && v !== '' && v != null)
      a.push(
        k[1] +
          ': ' +
          v +
          (k[0] === 'pH' ? '' : ' ' + (k[2] === '%' || k[2] === 'rpm' ? k[2] : c[k[0]].u)),
      );
  });
  return a;
}
function concTxt(st: TrialStep) {
  var c = st.cond || {},
    a: string[] = [];
  st.chems.forEach(function (ch) {
    var x = c.conc && c.conc[ch.id];
    if (x && x.v) a.push((ch.name || '?') + ': ' + x.v + ' ' + x.u);
  });
  return a;
}
function resTxt(st: TrialStep) {
  return resultText(st.res);
}
function nl(s: unknown) {
  return esc(s).replace(/\n/g, '<br>');
}
function chemRows(list: Project[]) {
  var m: any = {},
    order: string[] = [];
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      s.steps.forEach(function (st) {
        if (!isPresent(st)) return;
        st.chems.forEach(function (c) {
          if (!c.name) return;
          var k = c.name.trim().toLowerCase(),
            e = m[k];
          if (!e) {
            e = m[k] = { name: c.name.trim(), tot: {}, n: 0 };
            order.push(k);
          }
          e.n++;
          var a = num(c.amount);
          if (a != null) {
            var u = c.unit || '';
            e.tot[u] = (e.tot[u] || 0) + a;
          }
        });
      });
    });
  });
  return order.map(function (k) {
    return m[k];
  });
}
function chemTable(cr: ReturnType<typeof chemRows>) {
  return (
    '<table class="rp-tb rp-cm"><thead><tr><th>Hóa chất</th><th>Tổng định lượng</th><th>Số bước dùng</th></tr></thead><tbody>' +
    cr
      .map(function (e) {
        var t = Object.keys(e.tot)
          .map(function (u) {
            return fmt(e.tot[u], 2) + (u ? ' ' + esc(u) : '');
          })
          .join(' + ');
        return (
          '<tr><td>' +
          esc(e.name) +
          '</td><td>' +
          (t || '—') +
          '</td><td class="c">' +
          e.n +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}
/** First to last sample date. */
function periodOf(list: Project[]) {
  var dates = list.flatMap((p) => p.samples.map((s) => s.date)).filter(Boolean);
  dates.sort();
  return dates.length
    ? dates[0] === dates[dates.length - 1]
      ? fdate(dates[0])
      : fdate(dates[0]) + ' – ' + fdate(dates[dates.length - 1])
    : '—';
}
/** Chemicals of one trial with their amounts, one to a line. */
function chemCell(st: TrialStep) {
  return st.chems
    .filter((c) => c.name)
    .map(
      (c) => esc(c.name) + (c.amount ? ' · <b>' + esc(c.amount) + ' ' + esc(c.unit) + '</b>' : ''),
    )
    .join('<br>');
}

/* ---------- photos ---------- */
type Photo = { id?: string; src: string; name: string };
const photoKey = (im: Photo): string => im.id || im.src;
/** Ticked in "Ảnh nguyên liệu": shown with the materials, not with the sample. */
const isMaterial = (im: Photo): boolean => XO.matimg.includes(photoKey(im));
/** An attached document has no picture to show; it is listed by name. */
const isPhoto = (im: { src?: string; name?: string }): boolean =>
  !!im.src && !/\.(pdf|csv|xlsx?|docx?|txt)$/i.test(im.name || '');

export {
  condTxt,
  concTxt,
  resTxt,
  nl,
  chemRows,
  chemTable,
  periodOf,
  chemCell,
  photoKey,
  isMaterial,
  isPhoto,
};
export type { Photo };
