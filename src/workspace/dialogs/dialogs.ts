import { $, MASSF, esc, fmt, isVol, num, opts } from '../core/util';
import { all, countSteps, findStep, touch } from '../core/tree';
import { U } from '../core/constants';
import { S, save } from '../core/state';
import { render } from '../core/render';
import type { TrialStep } from '../../lib/workspace-types';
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
    '</h3></div><button class="x" data-act="close" aria-label="Đóng"><svg class="i"><use href="#i-x"/></svg></button></div>'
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
      '" placeholder="7.0" inputmode="decimal"><select disabled><option>—</option></select></div></div>' +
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
      '<div class="df"><button class="btn" data-act="clearCond" data-step="' +
      esc(id) +
      '">Xóa hết</button><button class="btn pri" data-act="close">Xong</button></div>',
    function () {
      touch(f.p);
      save();
      render();
    },
  );
}
function resDlg(id: string) {
  const f = findStep(id);
  if (!f) return;
  var st = f.st,
    r = (st.res = st.res || {});
  var idx = f.s.steps.indexOf(st) + 1;
  openDlg(
    dhead('Kết quả · ' + esc(f.s.code) + ' / bước ' + idx, 'Kết quả thí nghiệm') +
      '<div class="db">' +
      '<div class="fs"><small>Khối lượng</small>' +
      '<div class="fr"><label><i>m₀</i>Khối lượng ban đầu</label>' +
      qf(id, 'res.m0', r.m0 && r.m0.v, (r.m0 && r.m0.u) || 'g', U.mass) +
      '</div>' +
      '<div class="fr"><label><i>m₁</i>Khối lượng sau phản ứng</label>' +
      qf(id, 'res.m1', r.m1 && r.m1.v, (r.m1 && r.m1.u) || 'g', U.mass) +
      '</div></div>' +
      '<div class="fs"><small>Hiệu suất</small><div class="fr"><label><i>η</i>Hiệu suất</label><div class="qr"><input id="yIn" data-step="' +
      esc(id) +
      '" data-path="res.yield" value="' +
      esc(r.yield || '') +
      '" placeholder="0" inputmode="decimal"><select disabled><option>%</option></select></div></div>' +
      '<div class="calcy"><div><span class="tagm">Gợi ý · η = m₁ / m₀ × 100</span><div id="ySug" style="font-size:12px;font-weight:700;color:var(--g700);margin-top:3.2px"></div></div><button class="btn cy sm" data-act="applyY" data-step="' +
      esc(id) +
      '">Dùng giá trị</button></div>' +
      '<div class="hint">Với phản ứng tổng hợp, hãy nhập <b>m₀</b> là khối lượng lý thuyết của sản phẩm để η là hiệu suất thực tế.</div></div></div>' +
      '<div class="df"><button class="btn" data-act="clearRes" data-step="' +
      esc(id) +
      '">Xóa hết</button><button class="btn pri" data-act="close">Xong</button></div>',
    function () {
      touch(f.p);
      save();
      render();
    },
  );
  sugY(id);
}
function calcY(st: TrialStep): number | null {
  var r = st.res || {};
  var a = num(r.m0 && r.m0.v),
    b = num(r.m1 && r.m1.v);
  if (a == null || b == null || !a) return null;
  var ua = r.m0.u,
    ub = r.m1.u;
  if (isVol(ua) !== isVol(ub)) return null;
  return ((b * MASSF[ub]) / (a * MASSF[ua])) * 100;
}
function sugY(id: string) {
  var el = $('ySug');
  if (!el) return;
  var f = findStep(id),
    y = f ? calcY(f.st) : null;
  el.textContent =
    y == null
      ? 'Nhập m₀ và m₁ cùng loại đơn vị (khối lượng hoặc thể tích).'
      : '≈ ' + fmt(y, 2) + ' %';
  el.dataset.v = y == null ? '' : fmt(y, 2);
}

/* settings / profile / help */
function settingsDlg() {
  openDlg(
    dhead('Cài đặt', 'Cài đặt không gian làm việc') +
      '<div class="db"><div class="fs"><small>Tài khoản</small><div class="fr"><label>Tên đăng nhập</label><input class="ipt mono" id="setUsername" autocapitalize="none" spellcheck="false" placeholder="vd: ten.dang.nhap" value="' +
      esc(S.user.username || '') +
      '"></div><div class="fr"><label>Mã phòng lab</label><input class="ipt mono" id="setLab" value="' +
      esc(S.user.lab || '') +
      '"></div><div class="fr"><label>Ngôn ngữ</label><select class="ipt" id="setLanguage"><option value="vi"' +
      ((S.user.language || 'vi') === 'vi' ? ' selected' : '') +
      '>Tiếng Việt</option><option value="en"' +
      (S.user.language === 'en' ? ' selected' : '') +
      '>English</option></select><button class="btn sm" data-act="exportLanguageMap"><svg class="i"><use href="#i-down"/></svg>Tải bản dịch EN–VI</button></div><div class="fr"><label>Phiên đăng nhập</label><button class="btn sm" data-act="logoutAll"><svg class="i"><use href="#i-out"/></svg>Đăng xuất mọi thiết bị</button></div></div>' +
      '<div class="fs"><small>Dữ liệu</small><div class="hint">Dữ liệu gắn với tài khoản này.</div><div style="display:flex;gap:6.4px;flex-wrap:wrap"><button class="btn" data-act="exportJson"><svg class="i"><use href="#i-down"/></svg>Xuất JSON</button></div></div></div>' +
      '<div class="df"><button class="btn" data-act="close">Hủy</button><button class="btn pri" data-act="saveSettings">Lưu</button></div>',
  );
}
function profileDlg() {
  var ps = all();
  openDlg(
    dhead('Hồ sơ', 'Hồ sơ của bạn') +
      '<div class="db"><div style="display:flex;gap:12.8px;align-items:center"><span class="avbtn" style="width:51.2px;height:51.2px;font-size:19.2px;cursor:default">' +
      esc((S.user.name || '?').charAt(0).toUpperCase()) +
      '</span><div><b style="font-size:14.4px">' +
      esc(S.user.name) +
      '</b><div class="tagm" style="margin-top:3.2px">Nhà nghiên cứu · ' +
      esc(S.user.lab || '') +
      '</div></div></div>' +
      '<div class="stats" style="grid-template-columns:repeat(3,1fr);gap:8px"><div class="calcy" style="flex-direction:column;align-items:flex-start;gap:1.6px"><span class="tagm">Dự án</span><b>' +
      ps.length +
      '</b></div><div class="calcy" style="flex-direction:column;align-items:flex-start;gap:1.6px"><span class="tagm">Mẫu</span><b>' +
      ps.reduce(function (a, p) {
        return a + p.samples.length;
      }, 0) +
      '</b></div><div class="calcy" style="flex-direction:column;align-items:flex-start;gap:1.6px"><span class="tagm">Bước</span><b>' +
      countSteps() +
      '</b></div></div></div><div class="df"><button class="btn" data-act="settings">Chỉnh sửa</button><button class="btn pri" data-act="close">Đóng</button></div>',
  );
}
function helpDlg() {
  openDlg(
    dhead('Trợ giúp', 'Hướng dẫn nhanh') +
      '<div class="db" style="font-size:10.8px;line-height:1.6;color:var(--muted)">' +
      '<div class="fs"><small>Dự án</small><div>Mở cây dự án ở thanh bên. Nhấp đúp tên để đổi tên. Dùng <b>+</b> để thêm dự án con.</div></div>' +
      '<div class="fs"><small>Bảng thí nghiệm</small><div>Mỗi mẫu có nhiều bước. Thêm quy trình, điều kiện và kết quả ngay trong bảng.</div></div>' +
      '<div class="fs"><small>Phím tắt</small><div class="legendrow"><span><kbd>/</kbd> tìm kiếm</span><span><kbd>g</kbd> <kbd>m</kbd> tổng quan</span><span><kbd>g</kbd> <kbd>c</kbd> tính toán</span><span><kbd>g</kbd> <kbd>h</kbd> biểu đồ</span><span><kbd>Esc</kbd> đóng</span></div></div></div><div class="df"><button class="btn pri" data-act="close">Đã hiểu</button></div>',
  );
}

export { openDlg, closeDlg, dhead, condDlg, resDlg, sugY, settingsDlg, profileDlg, helpDlg };
