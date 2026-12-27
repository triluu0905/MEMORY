import { resultText } from '../../lib/result-fields';
import { fieldLinesHtml, trialStepOf } from '../../lib/field-export';
import { COND } from '../core/constants';
import { all, codeOf, finalYield, findP, pathOf, walk } from '../core/tree';
import { locale } from '../../lib/i18n';
import { esc, fdate, fmt, num } from '../core/util';
import { S } from '../core/state';
import { chartSVG, charts } from '../calc/chart-plot';
import { crumb } from '../shell/topbar';
import RP_CSS from '../../styles/report.css?raw';
import { isPresent, trialProgress } from '../../lib/trial-progress';
import type { Project, TrialStep } from '../../lib/workspace-types';
/* ---------- EXPORT ---------- */
var XO: any = {
  pid: null,
  sub: true,
  info: true,
  chem: true,
  table: true,
  img: true,
  charts: true,
  yield: true,
  sign: true,
  fmt: 'pdf',
  goal: '',
  concl: '',
  loaded: null,
};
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
function xList() {
  var p = findP(XO.pid);
  if (!p) return [];
  var a = [p];
  if (XO.sub)
    walk(p.children, function (c) {
      a.push(c);
    });
  return a;
}
function nl(s: unknown) {
  return esc(s).replace(/\n/g, '<br>');
}
function xKey() {
  return 'memory.xo.' + XO.pid;
}
function xLoad() {
  var o: any = {};
  try {
    o = JSON.parse(localStorage.getItem(xKey()) || '{}') || {};
  } catch (e) {
    o = {};
  }
  XO.goal = o.goal || '';
  XO.concl = o.concl || '';
  XO.loaded = XO.pid;
}
function xSave() {
  try {
    localStorage.setItem(xKey(), JSON.stringify({ goal: XO.goal, concl: XO.concl }));
  } catch (e) {}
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
function reportHTML() {
  var list = xList();
  if (!list.length) return '<p>Chưa chọn dự án.</p>';
  var root = list[0],
    now = new Date();
  var ns = 0,
    yl: number[] = [],
    dates: string[] = [];
  list.forEach(function (p) {
    ns += p.samples.length;
    p.samples.forEach(function (s) {
      if (s.date) dates.push(s.date);
      var y = finalYield(s);
      if (y != null) yl.push(y);
    });
  });
  dates.sort();
  var period = dates.length
    ? dates[0] === dates[dates.length - 1]
      ? fdate(dates[0])
      : fdate(dates[0]) + ' – ' + fdate(dates[dates.length - 1])
    : '—';
  var h =
    '<div class="rp-h"><img src="' +
    document.querySelector<any>('.brand img').src +
    '" alt=""><div><b>MEMORY</b><small>LAB NOTEBOOK · BÁO CÁO DỰ ÁN</small></div><div class="rp-d">' +
    now.toLocaleDateString(locale()) +
    ' ' +
    now.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) +
    '<br>' +
    esc(S.user.name) +
    ' · ' +
    esc(S.user.lab || '') +
    '</div></div>';
  h += '<div class="rp-t"><span>' + codeOf(root) + '</span><h1>' + esc(root.name) + '</h1></div>';
  if (XO.info)
    h +=
      '<div class="rp-k"><div><small>Người thực hiện</small><b>' +
      esc(S.user.name) +
      '</b></div><div><small>Phòng thí nghiệm</small><b>' +
      (esc(S.user.lab) || '—') +
      '</b></div><div><small>Thời gian thí nghiệm</small><b>' +
      period +
      '</b></div><div><small>Số mẫu</small><b>' +
      ns +
      '</b></div><div><small>Hiệu suất trung bình</small><b>' +
      (yl.length
        ? fmt(
            yl.reduce(function (a, b) {
              return a + b;
            }, 0) / yl.length,
            1,
          ) + ' %'
        : '—') +
      '</b></div></div>';
  if ((XO.goal || '').trim())
    h += '<h2>Mục tiêu</h2><div class="rp-tx">' + nl(XO.goal.trim()) + '</div>';
  if (XO.chem) {
    var cr = chemRows(list);
    if (cr.length)
      h +=
        '<h2>Hóa chất sử dụng</h2><table class="rp-tb rp-cm"><thead><tr><th>Hóa chất</th><th>Tổng định lượng</th><th>Số bước dùng</th></tr></thead><tbody>' +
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
        '</tbody></table>';
  }
  if (ns) {
    h +=
      '<h2>Kết quả chính</h2><table class="rp-tb rp-sm"><thead><tr><th>Mã mẫu</th><th>Dự án</th><th>Ngày</th><th>Số bước</th><th>Hiệu suất</th></tr></thead><tbody>';
    list.forEach(function (p) {
      p.samples.forEach(function (s) {
        var y = finalYield(s);
        h +=
          '<tr><td class="c"><b>' +
          esc(s.code) +
          '</b></td><td class="c">' +
          codeOf(p) +
          '</td><td class="c">' +
          fdate(s.date) +
          '</td><td class="c">' +
          trialProgress([s]).total +
          '</td><td class="c">' +
          (y != null ? fmt(y, 1) + ' %' : '—') +
          '</td></tr>';
      });
    });
    h += '</tbody></table>';
  }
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
              ' <em>' +
              b.p +
              '</em></span><i><b style="width:' +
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
    h += '<h2>Nhận xét và kết luận</h2><div class="rp-tx">' + nl(XO.concl.trim()) + '</div>';
  if (XO.sign)
    h +=
      '<div class="rp-sg"><div><b>Người thực hiện</b><span>(Ký, ghi rõ họ tên)</span><em>' +
      esc(S.user.name) +
      '</em></div><div><b>Người hướng dẫn</b><span>(Ký, ghi rõ họ tên)</span><em></em></div></div>';
  if (XO.table && ns) {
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
  h +=
    '<div class="rp-f">Xuất từ MEMORY · ' +
    now.toLocaleString(locale()) +
    ' · Dữ liệu thuộc ' +
    esc(S.user.lab || 'phòng thí nghiệm') +
    '</div>';
  return h;
}
function vExport() {
  crumb(['Không gian làm việc', 'Xuất dữ liệu']);
  var ps = all();
  if (!XO.pid || !findP(XO.pid)) XO.pid = S.lastP && findP(S.lastP) ? S.lastP : ps[0] && ps[0].id;
  if (XO.loaded !== XO.pid) xLoad();
  var fm = [
    ['pdf', 'PDF', 'Báo cáo nhiều trang, sẵn sàng in', '#C1654E'],
    ['png', 'PNG', 'Ảnh toàn bộ báo cáo', '#5F78BE'],
    ['xlsx', 'Excel', 'Bảng tính .xlsx nhiều sheet', '#2E9E73'],
  ];
  var cb = function (k: string, l: string, d: string) {
    return (
      '<label class="xo"><input type="checkbox" data-xo="' +
      k +
      '"' +
      (XO[k] ? ' checked' : '') +
      '><span><b>' +
      l +
      '</b><small>' +
      d +
      '</small></span></label>'
    );
  };
  return (
    '<div class="view"><div class="phead"><div><h1 style="margin:4.8px 0 0;font-family:var(--head);font-size:20.8px;font-weight:800;letter-spacing:.06em;text-transform:uppercase">Xuất dữ liệu</h1></div><div class="legendrow"><span>Xem trước rồi xuất.</span></div></div>' +
    '<div class="xwrap"><aside class="xside"><div class="card"><div class="ch"><div><h3>1 · Chọn dự án</h3></div></div><div class="sbody"><select class="sel" id="xp" style="width:100%">' +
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
    cb('sub', 'Bao gồm dự án con', 'Xuất cả cây dự án bên dưới') +
    '</div></div>' +
    '<div class="card"><div class="ch"><div><h3>2 · Nội dung</h3></div></div><div class="sbody">' +
    cb('info', 'Thông tin chung', 'Người thực hiện, thời gian, số mẫu') +
    cb('chem', 'Danh sách hóa chất', 'Tổng lượng từng hóa chất đã dùng') +
    cb('yield', 'Biểu đồ hiệu suất', 'So sánh hiệu suất các mẫu') +
    cb('table', 'Bảng thí nghiệm', 'Quy trình, hóa chất, điều kiện, kết quả') +
    cb('img', 'Hình ảnh', 'Ảnh đính kèm từng bước') +
    cb('charts', 'Biểu đồ đã gắn', 'Biểu đồ gắn với dự án') +
    cb('sign', 'Chữ ký', 'Người thực hiện và người hướng dẫn') +
    '<div class="xtx"><label><span>Mục tiêu</span><textarea class="ta" data-xt="goal" maxlength="1500" placeholder="Nhập mục tiêu thí nghiệm">' +
    esc(XO.goal) +
    '</textarea></label><label><span>Kết luận</span><textarea class="ta" data-xt="concl" maxlength="1500" placeholder="Nhập nhận xét và kết luận">' +
    esc(XO.concl) +
    '</textarea></label></div></div></div>' +
    '<div class="card"><div class="ch"><div><h3>3 · Định dạng</h3></div></div><div class="sbody"><div class="xfmt">' +
    fm
      .map(function (f) {
        return (
          '<button class="' +
          (XO.fmt === f[0] ? 'on' : '') +
          '" data-act="xfmt" data-k="' +
          f[0] +
          '"><span class="fi" style="background:' +
          f[3] +
          '">' +
          (f[0] === 'xlsx' ? 'XLS' : f[1].toUpperCase()) +
          '</span><b>' +
          f[1] +
          '</b><small>' +
          f[2] +
          '</small></button>'
        );
      })
      .join('') +
    '</div><button class="btn pri" data-act="doExport" id="xbtn" style="width:100%;height:36.8px;margin-top:4.8px"><svg class="i"><use href="#i-down"/></svg>Xuất ' +
    fm.find(function (f) {
      return f[0] === XO.fmt;
    })![1] +
    '</button></div></div></aside>' +
    '<section class="xprev"><div class="xbar"><span class="tagm">Xem trước</span><span class="tagm" id="xinfo"></span></div><div class="xscroll"><div class="paper" id="paper">' +
    reportHTML() +
    '</div></div></section></div></div>'
  );
}

document.head.insertAdjacentHTML('beforeend', '<style>' + RP_CSS + '</style>');

export { XO, xLoad, xSave, condTxt, concTxt, resTxt, xList, reportHTML, RP_CSS, vExport };
