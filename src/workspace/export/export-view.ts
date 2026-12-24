import { all, codeOf, findP, pathOf } from '../core/tree';
import { esc } from '../core/util';
import { S } from '../core/state';
import { crumb } from '../shell/topbar';
import { XO, xLoad } from './report';
/* ---------- EXPORT PAGE: options beside a live A4 preview ---------- */
var FORMATS = [
  ['pdf', 'PDF'],
  ['html', 'HTML'],
  ['png', 'PNG'],
  ['xlsx', 'Excel'],
];
var PARTS = [
  ['ana', 'Kết quả phân tích'],
  ['charts', 'Biểu đồ đã gắn'],
  ['yield', 'Thanh so sánh hiệu suất'],
  ['proc', 'Quy trình'],
  ['chem', 'Hóa chất sử dụng'],
  ['table', 'Phụ lục: nhật ký từng mẫu'],
  ['img', 'Hình ảnh trong phụ lục'],
  ['sign', 'Chữ ký'],
];
function check(k, label) {
  return (
    '<label class="xo"><input type="checkbox" data-xo="' +
    k +
    '"' +
    (XO[k] ? ' checked' : '') +
    '><span>' +
    label +
    '</span></label>'
  );
}
/** Marks the chosen format and names it on the button, without drawing the page again. */
function syncFormat() {
  document.querySelectorAll('[data-act="xfmt"]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.dataset.k === XO.fmt));
  });
  var f = FORMATS.find(function (x) {
    return x[0] === XO.fmt;
  });
  document.getElementById('xbtnt').textContent = 'Xuất ' + f[1];
  document.getElementById('xnote').hidden = XO.fmt !== 'xlsx';
}
function vExport() {
  crumb(['Không gian làm việc', 'Xuất dữ liệu']);
  var ps = all();
  if (!ps.length)
    return '<div class="view"><div class="phead"><div><h1>Xuất dữ liệu</h1></div></div><div class="card empty"><h3>Chưa có dự án để xuất</h3><p>Tạo dự án và thêm mẫu trước, rồi quay lại đây để xuất báo cáo.</p></div></div>';
  if (!XO.pid || !findP(XO.pid)) XO.pid = S.lastP && findP(S.lastP) ? S.lastP : ps[0].id;
  if (XO.loaded !== XO.pid) xLoad();
  return (
    '<div class="view"><div class="phead"><div><h1>Xuất dữ liệu</h1></div><div class="pact xact"><div class="xfmt" role="group" aria-label="Định dạng">' +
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
    '<p class="hint" id="xnote"' +
    (XO.fmt === 'xlsx' ? '' : ' hidden') +
    '>Tệp Excel luôn chứa toàn bộ số liệu của dự án. Các mục chọn bên dưới chỉ áp dụng cho báo cáo.</p>' +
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
    '<fieldset><legend class="xl">Nội dung báo cáo</legend>' +
    PARTS.map(function (p) {
      return check(p[0], p[1]);
    }).join('') +
    '</fieldset>' +
    '<label class="xl" for="xgoal">Mục tiêu</label><textarea class="ta" id="xgoal" data-xt="goal" maxlength="2000" placeholder="Nhập mục tiêu thí nghiệm">' +
    esc(XO.goal) +
    '</textarea><label class="xl" for="xconcl">Nhận xét và kết luận</label><textarea class="ta" id="xconcl" data-xt="concl" maxlength="2000" placeholder="Nhập nhận xét và kết luận">' +
    esc(XO.concl) +
    '</textarea></aside>' +
    '<section class="xprev" aria-label="Xem trước"><div class="xbar"><span>Xem trước</span><span id="xinfo"></span></div><div class="xscroll"><div class="paper sheets" id="paper"></div></div></section></div></div>'
  );
}

export { vExport, syncFormat };
