import { all, codeOf, finalYield, findP, pathOf } from '../core/tree';
import { esc } from '../core/util';
import { S } from '../core/state';
import { crumb } from '../shell/topbar';
import { XO, chemRows, xList, xLoad } from './report';
import { written } from './report-blocks';
import { paint } from './report-pages';
import { paintSheets } from './xlsx-preview';
import { charts } from '../calc/chart-plot';
import { isPresent } from '../../lib/trial-progress';
/* ---------- EXPORT PAGE: options beside a live A4 preview ---------- */
var FORMATS = [
  ['pdf', 'PDF'],
  ['html', 'HTML'],
  ['png', 'PNG'],
  ['xlsx', 'Excel'],
];
/** Report parts in the order they are printed. The number says how much the project has; null means always available. */
var PARTS: [string, string, ((list: any[]) => number) | null][] = [
  ['yield', 'Thanh so sánh hiệu suất', (l) => count(l, (p) => yields(p))],
  ['ana', 'Kết quả phân tích', (l) => count(l, (p) => (p.analyses || []).length)],
  [
    'charts',
    'Biểu đồ đã gắn',
    (l) => charts().filter((c) => l.some((p) => p.id === c.project)).length,
  ],
  ['proc', 'Quy trình', (l) => count(l, (p) => (p.processes || []).filter(written).length)],
  ['chem', 'Hóa chất sử dụng', (l) => chemRows(l).length],
  ['sign', 'Chữ ký', null],
  ['table', 'Phụ lục: nhật ký từng mẫu', (l) => count(l, (p) => p.samples.length)],
  ['img', 'Hình ảnh trong phụ lục', (l) => (XO.table ? count(l, pictures) : 0)],
];
function count(list, f) {
  return list.reduce(function (a, p) {
    return a + f(p);
  }, 0);
}
function yields(p) {
  return p.samples.filter(function (s) {
    return finalYield(s) != null;
  }).length;
}
function pictures(p) {
  return count(p.samples, function (s) {
    return count(s.steps, function (st) {
      return isPresent(st)
        ? st.images.filter(function (im) {
            return im.src;
          }).length
        : 0;
    });
  });
}
function check(k, label) {
  return (
    '<label class="xo' +
    (k === 'img' ? ' xo-in' : '') +
    '"><input type="checkbox" data-xo="' +
    k +
    '"' +
    (XO[k] ? ' checked' : '') +
    '><span>' +
    label +
    '</span><small></small></label>'
  );
}
/** Shows how much each part holds and switches off the parts this project cannot fill. The choice itself is kept. */
function syncParts() {
  var list = xList();
  PARTS.forEach(function (p) {
    var box = document.querySelector<HTMLInputElement>('[data-xo="' + p[0] + '"]'),
      n = p[2] ? p[2](list) : 1;
    if (!box) return;
    box.disabled = !n;
    box.checked = !!n && XO[p[0]];
    box.closest('label')!.querySelector('small')!.textContent = p[2] ? String(n) : '';
  });
  var sub = document.querySelector<HTMLInputElement>('[data-xo="sub"]');
  if (sub) sub.closest('label')!.hidden = !(findP(XO.pid) || { children: [] }).children.length;
}
/** Marks the chosen format, names it on the button, and swaps the report preview for the sheets of an Excel file. */
function syncFormat() {
  document.querySelectorAll<HTMLElement>('[data-act="xfmt"]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.dataset.k === XO.fmt));
  });
  var f = FORMATS.find(function (x) {
    return x[0] === XO.fmt;
  });
  document.getElementById('xbtnt').textContent = 'Xuất ' + f[1];
  var xl = XO.fmt === 'xlsx';
  document.querySelector('.xwrap').classList.toggle('xl-on', xl);
  if (xl) paintSheets();
  else paint();
}
/** Redraws what depends on the project or its options. */
function refresh() {
  syncParts();
  syncFormat();
}
function vExport() {
  crumb(['Không gian làm việc', 'Xuất dữ liệu']);
  var ps = all();
  if (!ps.length)
    return '<div class="view"><div class="phead"><div><h1>Xuất dữ liệu</h1></div></div><div class="card empty"><h3>Chưa có dự án để xuất</h3><p>Tạo dự án và thêm mẫu trước, rồi quay lại đây để xuất báo cáo.</p></div></div>';
  if (!XO.pid || !findP(XO.pid)) XO.pid = S.lastP && findP(S.lastP) ? S.lastP : ps[0].id;
  if (XO.loaded !== XO.pid) xLoad();
  return (
    '<div class="view"><div class="phead xhead"><h1>Xuất dữ liệu</h1><div class="pact xact"><div class="xfmt" role="group" aria-label="Định dạng">' +
    FORMATS.map(function (f) {
      return (
        '<button type="button" data-act="xfmt" data-k="' +
        f[0] +
        '" aria-pressed="' +
        (XO.fmt === f[0]) +
        '">' +
        f[1] +
        '</button>'
      );
    }).join('') +
    '</div><button type="button" class="btn pri" data-act="doExport" id="xbtn"><svg class="i"><use href="#i-down"/></svg><span id="xbtnt">Xuất ' +
    FORMATS.find(function (f) {
      return f[0] === XO.fmt;
    })[1] +
    '</span></button></div></div>' +
    '<div class="xwrap"><aside class="card xside"><label class="xl" for="xp">Dự án</label><select class="sel" id="xp">' +
    ps
      .map(function (p) {
        return (
          '<option value="' +
          esc(p.id) +
          '"' +
          (p.id === XO.pid ? ' selected' : '') +
          '>' +
          '  '.repeat(pathOf(p.id).length - 1) +
          codeOf(p) +
          ' · ' +
          esc(p.name) +
          '</option>'
        );
      })
      .join('') +
    '</select>' +
    check('sub', 'Bao gồm dự án con') +
    '<p class="xs-n xs-all">Tệp Excel luôn chứa toàn bộ số liệu của dự án.</p><div class="xrep"><fieldset><legend class="xl">Nội dung báo cáo</legend>' +
    PARTS.map(function (p) {
      return check(p[0], p[1]);
    }).join('') +
    '</fieldset>' +
    '<label class="xl" for="xgoal">Mục tiêu</label><textarea class="ta" id="xgoal" data-xt="goal" maxlength="2000" placeholder="Nhập mục tiêu thí nghiệm">' +
    esc(XO.goal) +
    '</textarea><label class="xl" for="xconcl">Nhận xét và kết luận</label><textarea class="ta" id="xconcl" data-xt="concl" maxlength="2000" placeholder="Nhập nhận xét và kết luận">' +
    esc(XO.concl) +
    '</textarea><p class="xs-n">Tự lưu trên trình duyệt này.</p></div></aside>' +
    '<section class="xprev" aria-label="Xem trước"><div class="xbar"><b>Xem trước</b><span id="xinfo"></span><span class="xnav"><button type="button" class="btn sm icon" data-act="xpage" data-k="-1" aria-label="Trang trước"><svg class="i"><use href="#i-left"/></svg></button><button type="button" class="btn sm icon" data-act="xpage" data-k="1" aria-label="Trang sau"><svg class="i"><use href="#i-right"/></svg></button></span><button type="button" class="btn sm" id="xzoom" data-act="xzoom" aria-pressed="false" hidden><svg class="i"><use href="#i-search"/></svg>Cỡ thật</button></div><div class="xscroll" id="xscroll"><div class="paper sheets" id="paper"></div><div id="xsheets"></div></div></section></div></div>'
  );
}

export { vExport, syncFormat, refresh };
