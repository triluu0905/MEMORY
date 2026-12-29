import { iconSvg } from '../../ui/icon';
import { btnClass, xClass } from '../../ui/button';
import { $, esc, opts } from '../core/util';
import { findStep, touch } from '../core/tree';
import { U } from '../core/constants';
import { S, save } from '../core/state';
import { render } from '../core/render';
import { resDlg, sugY } from './results';
/* ---------- dialogs ---------- */
var dlgClose: (() => void) | null = null;
function openDlg(html: string, onClose: (() => void) | null = null) {
  $('dlg').innerHTML = html;
  $('scrim').classList.add('on');
  dlgClose = onClose || null;
  setTimeout(function () {
    var f = $('dlg').querySelector('input,select,button.pri');
    if (f) f.focus();
  }, 60);
}
function closeDlg() {
  if (!$('scrim').classList.contains('on')) return;
  $('scrim').classList.remove('on');
  var c = dlgClose;
  dlgClose = null;
  if (c) c();
}
$('scrim').addEventListener('mousedown', function (e: MouseEvent) {
  if ((e.target as HTMLInputElement) === $('scrim')) closeDlg();
});
function dhead(tag: string, title: string): string {
  return (
    '<div class="dh"><div><span class="tagm">' +
    tag +
    '</span><h3>' +
    title +
    '</h3></div><button ' +
    xClass() +
    ' data-act="close" aria-label="Đóng">' +
    iconSvg('x') +
    '</button></div>'
  );
}
function qf(stId: string, path: string, v: unknown, u: string, list: string[], ph = '0'): string {
  return (
    '<div class="qr"><input data-step="' +
    esc(stId) +
    '" data-path="' +
    path +
    '.v" value="' +
    esc(v || '') +
    '" placeholder="' +
    (ph || '0') +
    '" inputmode="decimal">' +
    (list.length < 2
      ? '<span class="qu">' + esc(list[0]) + '</span>'
      : '<select data-menu="1" data-step="' +
        esc(stId) +
        '" data-path="' +
        path +
        '.u">' +
        opts(list, u) +
        '</select>') +
    '</div>'
  );
}
function condDlg(id: string) {
  const f = findStep(id);
  if (!f) return;
  var st = f.st,
    c = (st.cond = st.cond || {});
  c.conc = c.conc || {};
  var idx = f.s.steps.indexOf(st) + 1;
  openDlg(
    dhead('Điều kiện · ' + esc(f.s.code) + ' / bước ' + idx, 'Điều kiện thí nghiệm') +
      '<div class="db">' +
      '<div class="fs"><small>Môi trường</small>' +
      '<div class="fr"><label><i>pH</i>pH</label><div class="qr"><input data-step="' +
      esc(id) +
      '" data-path="cond.pH" value="' +
      esc(c.pH || '') +
      '" placeholder="7.0" inputmode="decimal"><select data-menu="1" disabled><option>—</option></select></div></div>' +
      '<div class="fr"><label><i>T</i>Nhiệt độ</label>' +
      qf(id, 'cond.temp', c.temp && c.temp.v, (c.temp && c.temp.u) || '°C', U.temp, '25') +
      '</div>' +
      '<div class="fr"><label><i>t</i>Thời gian</label>' +
      qf(id, 'cond.time', c.time && c.time.v, (c.time && c.time.u) || 'min', U.time, '30') +
      '</div>' +
      '<div class="fr"><label><i>ω</i>Tốc độ khuấy</label>' +
      qf(id, 'cond.stir', c.stir && c.stir.v, 'rpm', ['rpm'], '300') +
      '</div>' +
      '<div class="fr"><label><i>RH</i>Độ ẩm</label>' +
      qf(id, 'cond.hum', c.hum && c.hum.v, '%', ['%'], '50') +
      '</div>' +
      '<div class="fr"><label><i>P</i>Áp suất</label>' +
      qf(id, 'cond.pres', c.pres && c.pres.v, (c.pres && c.pres.u) || 'atm', U.pres, '1') +
      '</div></div>' +
      '<div class="hint">Thông tin sẽ hiện trong cột <b>Điều kiện</b>.</div></div>' +
      '<div class="df"><button ' +
      btnClass() +
      ' data-act="clearCond" data-step="' +
      esc(id) +
      '">Xóa hết</button><button ' +
      btnClass(['pri']) +
      ' data-act="close">Xong</button></div>',
    function () {
      touch(f.p);
      save();
      render();
    },
  );
}
/* help */
function helpDlg() {
  openDlg(
    dhead('Trợ giúp', 'Hướng dẫn nhanh') +
      '<div class="db" style="font-size:10.8px;line-height:1.6;color:var(--muted)">' +
      '<div class="fs"><small>Dự án</small><div>Mở cây dự án ở thanh bên. Nhấp đúp tên để đổi tên. Dùng <b>+</b> để thêm dự án con.</div></div>' +
      '<div class="fs"><small>Bảng thí nghiệm</small><div>Mỗi mẫu có nhiều bước. Thêm quy trình, điều kiện và kết quả ngay trong bảng.</div></div>' +
      '<div class="fs"><small>Phím tắt</small><div class="legendrow"><span><kbd>/</kbd> tìm kiếm</span><span><kbd>g</kbd> <kbd>m</kbd> tổng quan</span><span><kbd>g</kbd> <kbd>c</kbd> tính toán</span><span><kbd>g</kbd> <kbd>h</kbd> biểu đồ</span><span><kbd>Esc</kbd> đóng</span></div></div></div><div class="df"><button ' +
      btnClass(['pri']) +
      ' data-act="close">Đã hiểu</button></div>',
  );
}

export { openDlg, closeDlg, dhead, condDlg, resDlg, sugY, helpDlg };
