import { cardHead } from '../../ui/card-head';
import { iconSvg } from '../../ui/icon';
import { selClass, taClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { pageHead } from '../../ui/page-head';
import { resultText } from '../../lib/result-fields';
import { fieldLinesHtml, trialStepOf } from '../../lib/field-export';
import { COND } from '../core/constants';
import { all, codeOf, finalYield, findP, pathOf } from '../core/tree';
import { $, esc, fdate, fmt, num, today } from '../core/util';
import { S } from '../core/state';
import { chartSVG, charts } from '../calc/chart-plot';
import { loadPeople } from '../project/process';
import { crumb } from '../shell/topbar';
import BASE_CSS from '../../styles/report.css?raw';
import TPL_CSS from '../../styles/report-templates.css?raw';
import { reportHeadBlock } from '../../lib/lab-catalog';
import { head, headerNote, loadHeader } from './report-header';
import { mainTable } from './report-results';
import { styled, styleHTML, tplHTML } from './report-style';
import { articleHTML } from './report-article';
import { businessHTML } from './report-business';
import { group, headFields, infoFields } from './report-fields';
import { loadSpectra, measures } from './report-measures';
import { equipmentOf, materialsOf, projectFields } from './report-project';
import { XO, xList, pickHTML, xPick, xSyncPick, xLoad, xSave } from './report-state';
import { isPresent } from '../../lib/trial-progress';
import type { Project, TrialStep } from '../../lib/workspace-types';
/* ---------- EXPORT ---------- */
const RP_CSS = BASE_CSS + TPL_CSS;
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
function signature() {
  if (!XO.sign) return '';
  return (
    '<div class="rp-sg"><div><b>Người thực hiện</b><span>(Ký, ghi rõ họ tên)</span><em>' +
    esc(XO.author.trim()) +
    '</em></div><div><b>Người hướng dẫn</b><span>(Ký, ghi rõ họ tên)</span><em></em></div></div>'
  );
}
/** Every trial of the chosen samples, step by step. */
function appendix(list: Project[]) {
  var h = '';
  if (XO.table && list.some((p) => p.samples.length)) {
    h += '<h2 class="rp-ap">Phụ lục · Bảng thí nghiệm chi tiết</h2>';
    list.forEach(function (p) {
      if (!p.samples.length) return;
      h += '<h3 class="rp-p">' + codeOf(p) + ' · ' + esc(p.name) + '</h3>';
      h +=
        '<table class="rp-tb"><thead><tr><th>Mã mẫu</th><th>Bước</th><th>Ngày</th><th>Quy trình</th><th>Hóa chất · Định lượng</th><th>Nồng độ</th><th>Điều kiện</th><th>Kết quả</th><th>Ghi chú</th></tr></thead><tbody>';
      var shown = 0;
      p.samples.forEach(function (s) {
        var vis = s.steps.filter(isPresent);
        if (!vis.length) return;
        if (shown++) h += '<tr class="sp"><td colspan="9"></td></tr>';
        var rs =
          vis.length +
          (XO.img
            ? vis.filter(function (t) {
                return t.images.some(function (im) {
                  return im.src;
                });
              }).length
            : 0);
        s.steps.forEach(function (st, i) {
          if (!isPresent(st)) return;
          var first = !s.steps.slice(0, i).some(isPresent);
          h +=
            '<tr>' +
            (first ? '<td rowspan="' + rs + '" class="no">' + esc(s.code) + '</td>' : '') +
            '<td class="c">' +
            (i + 1) +
            '</td><td class="c">' +
            fdate(s.date) +
            '</td><td>' +
            esc(st.procText) +
            (st.procFile ? '<div class="f">📎 ' + esc(st.procFile.name) + '</div>' : '') +
            '</td><td>' +
            st.chems
              .filter(function (c) {
                return c.name;
              })
              .map(function (c) {
                return (
                  esc(c.name) +
                  (c.amount ? ' · <b>' + esc(c.amount) + ' ' + esc(c.unit) + '</b>' : '')
                );
              })
              .join('<br>') +
            '</td><td>' +
            concTxt(st).map(esc).join('<br>') +
            '</td><td>' +
            condTxt(st).map(esc).join('<br>') +
            '</td><td>' +
            resTxt(st)
              .map(esc)
              .concat(fieldLinesHtml(trialStepOf(p, s, i), st, esc))
              .join('<br>') +
            '</td><td>' +
            esc(st.note) +
            '</td></tr>';
          if (
            XO.img &&
            st.images.some(function (im) {
              return im.src;
            })
          )
            h +=
              '<tr class="im"><td colspan="9"><div>' +
              st.images
                .filter(function (im) {
                  return im.src;
                })
                .map(function (im) {
                  return (
                    '<figure><img src="' +
                    esc(im.src) +
                    '" alt=""><figcaption>' +
                    esc(im.name) +
                    '</figcaption></figure>'
                  );
                })
                .join('') +
              '</div></td></tr>';
        });
      });
      h += '</tbody></table>';
    });
  }
  return h;
}
function footer() {
  return (
    '<div class="rp-f">Xuất từ MEMORY · Dữ liệu thuộc ' +
    esc(head().name || 'phòng thí nghiệm') +
    '</div>'
  );
}
/** Ticked sections that have nothing to print. Shown above the preview, never in the exported file. */
function emptySections() {
  var list = xList(),
    ids = list.map(function (p) {
      return p.id;
    }),
    samples = list.flatMap(function (p) {
      return p.samples;
    }),
    a: string[] = [];
  if (!list.length) return a;
  var purpose = XO.tpl === 'std' ? '' : list[0].purpose;
  if (!(XO.goal || purpose || '').trim()) a.push('Mục tiêu');
  if (XO.chem && !chemRows(list).length) a.push('Hóa chất sử dụng');
  if (!samples.length) a.push('Kết quả chính');
  if (XO.yield && !samples.some((s) => finalYield(s) != null)) a.push('Hiệu suất theo mẫu');
  if (XO.charts && !charts().some((c) => ids.indexOf(c.project) > -1)) a.push('Biểu đồ');
  if (!(XO.concl || '').trim()) a.push('Nhận xét và kết luận');
  if (XO.tpl !== 'std') {
    if (!equipmentOf(list).length) a.push('Thiết bị');
    if (!materialsOf(list).length) a.push('Nguyên liệu');
    if (XO.meas && !measures(list).length) a.push('Kết quả phép đo');
  }
  return a;
}
function emptyHTML() {
  var a = emptySections();
  return a.length
    ? '<b>Chưa có dữ liệu, không đưa vào báo cáo:</b> ' +
        a.map((n) => '<span>' + n + '</span>').join(' · ')
    : '';
}
/** Redraw the preview and the empty-section notice together. */
function xPaint() {
  $('paper').innerHTML = reportHTML();
  $('xempty').innerHTML = emptyHTML();
  void spectraReady();
}
/** Spectra are drawn once their files are read. Resolves when the preview shows them all. */
async function spectraReady() {
  if (XO.tpl !== 'std' && (await loadSpectra(xList())) && document.getElementById('paper'))
    xPaint();
}
/** Read the lab's header again and redraw what shows it (TECH.md T3). */
function xHead() {
  void loadHeader().then(function () {
    var note = document.getElementById('xhead');
    if (!note) return;
    note.textContent = headerNote();
    var box = document.querySelector('[data-xh="lab"]')!.closest('label')!;
    box.querySelector('small')?.remove();
    if (!head().name.trim())
      box.insertAdjacentHTML('beforeend', '<small>Chưa có trong hồ sơ</small>');
    xPaint();
  });
}
function reportHTML() {
  var list = xList();
  if (!list.length) return '<p>Chưa chọn dự án.</p>';
  if (XO.tpl === 'art') return styled(articleHTML(list) + footer(), XO.font, XO.size, 'art');
  if (XO.tpl === 'biz') return styled(businessHTML(list) + footer(), XO.font, XO.size, 'biz');
  var root = list[0];
  var ns = 0,
    yl: number[] = [];
  list.forEach(function (p) {
    ns += p.samples.length;
    p.samples.forEach(function (s) {
      var y = finalYield(s);
      if (y != null) yl.push(y);
    });
  });
  var period = periodOf(list);
  // The header names the lab and the report, never the app.
  var shown = (k: string) => !XO.hide.includes(k);
  var top = head();
  var h =
    '<div class="rp-h"><div>' +
    reportHeadBlock(top, shown('lab')) +
    '</div>' +
    (shown('date') ? '<div class="rp-d"><span>Ngày lập</span> ' + fdate(today()) + '</div>' : '') +
    '</div>';
  h += '<div class="rp-t"><span>' + codeOf(root) + '</span><h1>' + esc(root.name) + '</h1></div>';
  if (XO.info) {
    var avg = yl.length
      ? fmt(
          yl.reduce(function (a, b) {
            return a + b;
          }, 0) / yl.length,
          1,
        ) + ' %'
      : '—';
    var rows = [
      ['author', 'Người thực hiện', esc(XO.author.trim()) || '—'],
      ['period', 'Thời gian thí nghiệm', period],
      ['count', 'Số mẫu', String(ns)],
      ['avg', 'Hiệu suất trung bình', avg],
    ].filter((r) => shown(r[0]));
    if (rows.length)
      h +=
        '<table class="rp-k"><tbody>' +
        rows
          .map(function (r) {
            return '<tr><th scope="row">' + r[1] + '</th><td>' + r[2] + '</td></tr>';
          })
          .join('') +
        '</tbody></table>';
  }
  if ((XO.goal || '').trim()) h += '<h2>Mục tiêu</h2><div>' + nl(XO.goal.trim()) + '</div>';
  if (XO.chem) {
    var cr = chemRows(list);
    if (cr.length) h += '<h2>Hóa chất sử dụng</h2>' + chemTable(cr);
  }
  // A project column or label says nothing when every sample comes from one project.
  var many = list.filter((p) => p.samples.length).length > 1;
  if (ns) h += '<h2>Kết quả chính</h2>' + mainTable(list, many);
  if (XO.yield) {
    var bars: { c: string; y: number; p: string }[] = [];
    list.forEach(function (p) {
      p.samples.forEach(function (s) {
        var y = finalYield(s);
        if (y != null) bars.push({ c: s.code, y: y, p: codeOf(p) });
      });
    });
    if (bars.length) {
      var m = Math.max.apply(
        null,
        bars.map(function (b) {
          return b.y;
        }),
      );
      h +=
        '<h2>Hiệu suất theo mẫu</h2><div class="rp-bars">' +
        bars
          .map(function (b) {
            return (
              '<div><span>' +
              esc(b.c) +
              (many ? ' <em>' + b.p + '</em>' : '') +
              '</span><i><b style="width:' +
              (b.y / m) * 100 +
              '%"></b></i><strong>' +
              fmt(b.y, 1) +
              ' %</strong></div>'
            );
          })
          .join('') +
        '</div>';
    }
  }
  if (XO.charts) {
    var ids = list.map(function (p) {
        return p.id;
      }),
      cs = charts().filter(function (c) {
        return ids.indexOf(c.project) > -1;
      });
    if (cs.length) {
      h += '<h2>Biểu đồ</h2>';
      cs.forEach(function (c) {
        var r = chartSVG(c, 760, 440);
        h +=
          '<div class="rp-c">' + r.svg + '<div class="rp-cr">' + (r.o.res || '') + '</div></div>';
      });
    }
  }
  if ((XO.concl || '').trim())
    h += '<h2>Nhận xét và kết luận</h2><div>' + nl(XO.concl.trim()) + '</div>';
  h += signature() + appendix(list);
  return styled(h + footer(), XO.font, XO.size);
}
function vExport() {
  crumb(['Không gian làm việc', 'Xuất dữ liệu']);
  // Names of the people in charge of the steps.
  loadPeople();
  var ps = all();
  if (!XO.pid || !findP(XO.pid)) XO.pid = S.lastP && findP(S.lastP) ? S.lastP : ps[0] && ps[0].id;
  if (XO.loaded !== XO.pid) xLoad();
  var fm = [
    ['pdf', 'PDF', 'Mở hộp thoại in, chọn Lưu thành PDF'],
    ['png', 'PNG', 'Ảnh toàn bộ báo cáo'],
    ['xlsx', 'Excel', 'Bảng tính .xlsx nhiều sheet'],
  ];
  var cb = function (k: string, l: string) {
    return (
      '<label class="xo"><input type="checkbox" data-xo="' +
      k +
      '"' +
      (XO[k] ? ' checked' : '') +
      '><span><b>' +
      l +
      '</b></span></label>'
    );
  };
  var area = (k: string, l: string, hint: string) =>
    '<label><span>' +
    l +
    '</span><textarea ' +
    taClass() +
    ' data-xt="' +
    k +
    '" maxlength="1500" placeholder="' +
    hint +
    '">' +
    esc(XO[k]) +
    '</textarea></label>';
  return (
    '<div class="view">' +
    pageHead('Xuất dữ liệu', 'Xem trước rồi xuất.') +
    '<div class="xwrap"><aside class="xside"><div class="card">' +
    cardHead({ title: 'Chọn dự án' }) +
    '<div class="sbody"><select data-menu="1" ' +
    selClass() +
    ' id="xp" style="width:100%">' +
    ps
      .map(function (p) {
        return (
          '<option value="' +
          esc(p.id) +
          '"' +
          (p.id === XO.pid ? ' selected' : '') +
          '>' +
          '  '.repeat(pathOf(p.id).length - 1) +
          codeOf(p) +
          ' · ' +
          esc(p.name) +
          '</option>'
        );
      })
      .join('') +
    '</select>' +
    cb('sub', 'Bao gồm dự án con') +
    '<div class="xtx xtpl">' +
    tplHTML(XO.tpl) +
    '</div><div id="xpick">' +
    pickHTML() +
    '</div>' +
    '</div></div>' +
    '<p class="xempty" id="xhead" role="status">' +
    headerNote() +
    '</p><div class="card xgrps">' +
    group(
      'body',
      'Nội dung',
      cb('info', 'Thông tin chung') +
        infoFields(XO.hide, XO.author) +
        cb('chem', 'Danh sách hóa chất') +
        cb('yield', 'Biểu đồ hiệu suất') +
        cb('table', 'Bảng thí nghiệm') +
        cb('img', 'Hình ảnh') +
        cb('charts', 'Biểu đồ đã gắn') +
        '<div class="xrep">' +
        cb('meas', 'Kết quả phép đo') +
        '</div>' +
        cb('sign', 'Chữ ký'),
      true,
    ) +
    '<div class="xrep">' +
    group('proj', 'Thông tin đề tài', projectFields()) +
    '</div>' +
    group(
      'look',
      'Trình bày',
      headFields(XO.hide, head().name.trim()) +
        '<div class="xtx">' +
        styleHTML(XO.font, XO.size) +
        '</div>',
    ) +
    group(
      'note',
      'Ghi thêm',
      '<div class="xtx">' +
        area('goal', 'Mục tiêu', 'Nhập mục tiêu thí nghiệm') +
        area('concl', 'Kết luận', 'Nhập nhận xét và kết luận') +
        '<div class="xtx xart">' +
        area('abs', 'Tóm tắt', 'Để trống thì tự viết từ số liệu') +
        area('refs', 'Tài liệu tham khảo', 'Mỗi dòng một tài liệu') +
        '</div>' +
        '</div>',
    ) +
    '</div></aside>' +
    '<section class="xprev"><div class="xbar"><div><span class="tagm">Xem trước</span><span class="tagm" id="xinfo"></span></div><div class="xact"><div class="seg" role="group" aria-label="Định dạng">' +
    fm
      .map(function (f) {
        return (
          '<button type="button" class="' +
          (XO.fmt === f[0] ? 'on' : '') +
          '" aria-pressed="' +
          (XO.fmt === f[0]) +
          '" title="' +
          f[2] +
          '" data-act="xfmt" data-k="' +
          f[0] +
          '">' +
          f[1] +
          '</button>'
        );
      })
      .join('') +
    '</div><button ' +
    btnClass(['pri']) +
    ' data-act="doExport" id="xbtn">' +
    iconSvg('down') +
    'Xuất ' +
    fm.find(function (f) {
      return f[0] === XO.fmt;
    })![1] +
    '</button></div></div><div class="xempty" id="xempty" role="status">' +
    emptyHTML() +
    '</div><div class="xscroll"><div class="paper" id="paper">' +
    reportHTML() +
    '</div></div></section></div></div>'
  );
}

document.head.insertAdjacentHTML('beforeend', '<style>' + RP_CSS + '</style>');

export {
  XO,
  xLoad,
  xSave,
  condTxt,
  concTxt,
  resTxt,
  xList,
  reportHTML,
  xPaint,
  spectraReady,
  xHead,
  pickHTML,
  xPick,
  xSyncPick,
  RP_CSS,
  vExport,
  chemRows,
  chemTable,
  nl,
  periodOf,
  signature,
};
