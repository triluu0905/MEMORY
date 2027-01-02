import { iconSvg } from '../../ui/icon';
import { noteClass } from '../../ui/field';
import { btnClass, xClass } from '../../ui/button';
import { stepFieldsButton } from '../dialogs/step-fields-button';
import type { Project, TrialStep } from '../../lib/workspace-types';
import { S } from '../core/state';
import { taskCell } from './task-ui';
import { procWho, soloP } from './task-assign';
import { PEOPLE, procAsk, procSamples, procSel, stStyle, stepHasData } from './process';
import { detailLines } from './cells';
import { esc } from '../core/util';
import { paOwns } from '../../access/project-access-ui';
import { presentTrials, trialProgress } from '../../lib/trial-progress';
import { flowBox, procView } from './flows';
import { crumb } from '../shell/topbar';
/* Where the Quy trình panel sits on the Thí nghiệm tab: hidden (default, so the table gets the full width), left, top or right.
   The key is new so every user starts hidden once; the panel opens from Tùy chỉnh > Vị trí quy trình. */
function wsDock() {
  var d = S.open.wspPos;
  return d === 'left' || d === 'top' || d === 'right' ? (d as string) : 'hide';
}
function procPanel(p: Project) {
  var pr = procSel(p),
    bare = pr.steps.every(function (x) {
      return !x.title && !detailLines(x.detail).length;
    });
  var h =
    '<aside class="wsp card"><div class="wsh"><div><h3>Quy trình</h3></div><div class="wsb"><button type="button" ' +
    btnClass(['sm', 'icon']) +
    ' data-ptab="process" title="Mở tab Quy trình: thêm, xóa, đổi thứ tự bước, giao người phụ trách" aria-label="Mở tab Quy trình">' +
    iconSvg('edit') +
    '</button><button type="button" ' +
    btnClass(['sm', 'icon']) +
    ' data-act="wsDock" aria-haspopup="menu" title="Đổi vị trí quy trình" aria-label="Đổi vị trí quy trình">' +
    iconSvg('dots') +
    '</button><button type="button" ' +
    btnClass(['sm', 'icon']) +
    ' data-act="wsDockSet" data-dock="hide" title="Ẩn quy trình" aria-label="Ẩn quy trình">' +
    iconSvg('right', { style: 'transform:rotate(180deg)' }) +
    '</button></div></div>';
  h +=
    '<ol class="wst">' +
    pr.steps
      .map(function (x, i) {
        var L = detailLines(x.detail);
        return (
          '<li><button type="button" class="wsn" style="' +
          stStyle(pr, i) +
          '" data-act="stColor" data-proc="' +
          esc(pr.id) +
          '" data-k="' +
          i +
          '" title="Đổi màu bước ' +
          (i + 1) +
          '" aria-label="Đổi màu bước ' +
          (i + 1) +
          '">' +
          (i + 1) +
          '</button><div class="wsc"><input class="wsti" value="' +
          esc(x.title) +
          '" placeholder="Bước ' +
          (i + 1) +
          '" data-ptitle="' +
          esc(x.id) +
          '" data-proc="' +
          esc(pr.id) +
          '" aria-label="Tên bước ' +
          (i + 1) +
          '">' +
          (L.length
            ? '<ol>' +
              L.map(function (l) {
                return '<li>' + esc(l) + '</li>';
              }).join('') +
              '</ol>'
            : '') +
          '</div></li>'
        );
      })
      .join('') +
    '</ol>' +
    (pr.srcName
      ? '<div class="fchip"><span class="ex">' +
        esc((pr.srcName.split('.').pop() || '').slice(0, 4).toUpperCase()) +
        '</span><span title="' +
        esc(pr.srcName) +
        '">' +
        esc(pr.srcName) +
        '</span><button type="button" data-act="procRmSrc" data-proc="' +
        esc(pr.id) +
        '" aria-label="Gỡ tên tệp nguồn">×</button></div>'
      : '') +
    (bare
      ? '<button type="button" class="wsnone" data-ptab="process"><b>Chưa mô tả quy trình</b><span>Gõ tên bước ở trên, hoặc mở tab Quy trình để nhập từ file hay dán văn bản.</span></button>'
      : '') +
    (bare
      ? ''
      : '<div class="prow"><button type="button" ' +
        btnClass(['sm']) +
        ' data-ptab="process">' +
        iconSvg('sub') +
        'Mở tab Quy trình</button></div>') +
    '<div class="wsl">Ghi chú chung</div><textarea ' +
    noteClass('wsnote') +
    ' data-pnote="' +
    esc(pr.id) +
    '" placeholder="Lưu ý an toàn, quy tắc…" title="Nguyên tắc chung, lưu ý an toàn, điều cần nhớ cho cả quy trình…" aria-label="Ghi chú chung của quy trình">' +
    esc(pr.note || '') +
    '</textarea>' +
    '<div class="wsrz" data-wsrz role="separator" aria-orientation="vertical" aria-label="Kéo để đổi độ rộng" tabindex="0"></div></aside>';
  return h;
}
function vProcess(p: Project) {
  var pr = procSel(p),
    pv = procView[p.id],
    sm = procSamples(p, pr),
    pid = esc(pr.id);
  var h =
    '<div class="card pcard"><div class="pchips" role="tablist" aria-label="Quy trình của dự án">' +
    p.processes
      .map(function (x) {
        var on = x.id === pr.id;
        return (
          '<button type="button" role="tab" aria-selected="' +
          on +
          '" class="pchip' +
          (on ? ' on' : '') +
          '" data-act="procPick" data-proc="' +
          esc(x.id) +
          '">' +
          esc(x.name) +
          '<small>' +
          x.steps.length +
          ' bước</small></button>'
        );
      })
      .join('') +
    '<button type="button" ' +
    btnClass() +
    ' data-act="procClone">' +
    iconSvg('plus') +
    'Thêm quy trình</button></div>' +
    '<div class="prow"><input class="pin pname" value="' +
    esc(pr.name) +
    '" data-pname="' +
    pid +
    '" aria-label="Tên quy trình">' +
    procWho(p, pr) +
    '<button type="button" ' +
    btnClass(['dg']) +
    ' data-act="procDel" data-proc="' +
    pid +
    '" title="Xóa quy trình" aria-label="Xóa quy trình"' +
    (p.processes.length < 2 ? ' disabled' : '') +
    '>' +
    iconSvg('trash') +
    '</button></div>' +
    '<p class="phint">' +
    (soloP(p)
      ? 'Thêm, xóa và đổi thứ tự bước ở đây. Bảng Thí nghiệm tự cập nhật theo. Đặt hạn chót ở thẻ Tổng quan.' +
        (PEOPLE.people.length > 1
          ? ' <span>Muốn giao việc cho người khác, cấp quyền sửa dự án cho họ trước.</span>'
          : '')
      : paOwns(p.id)
        ? 'Chọn một người cho cả quy trình, hoặc chọn riêng ở từng bước. Đặt hạn ở thẻ Tổng quan.'
        : 'Chủ dự án giao người phụ trách. Bảng Thí nghiệm tự cập nhật theo các bước ở đây.') +
    '</p>' +
    '<div class="pchips" role="tablist" aria-label="Kiểu xem"><button type="button" role="tab" aria-selected="' +
    (pv !== 'flow') +
    '" class="pchip' +
    (pv !== 'flow' ? ' on' : '') +
    '" data-act="procView" data-v="table">Bảng</button><button type="button" role="tab" aria-selected="' +
    (pv === 'flow') +
    '" class="pchip' +
    (pv === 'flow' ? ' on' : '') +
    '" data-act="procView" data-v="flow">Sơ đồ</button></div>';
  if (pv === 'flow') return h + flowBox(pr) + '</div>';
  h +=
    '<div class="pwrap"><table class="pstbl"><thead><tr><th>#</th><th>Tên bước</th>' +
    '<th>' +
    (soloP(p) ? 'Hạn chót' : 'Phụ trách và hạn') +
    '</th>' +
    '<th>Lần thử</th><th><span class="sr">Thao tác</span></th></tr></thead><tbody>';
  pr.steps.forEach(function (x, i) {
    var pg = trialProgress(sm, { step: i }),
      done = pg.done,
      here = pg.total,
      data = presentTrials(sm, { step: i }).filter(function (x) {
        return stepHasData(x.trial as TrialStep);
      }).length;
    var own = taskCell(p, pr, i);
    h +=
      '<tr data-pi="' +
      i +
      '"><td class="pn"><span class="pnw"><button type="button" class="pgrip" data-proc="' +
      pid +
      '" data-k="' +
      i +
      '" aria-label="Kéo để đổi thứ tự bước ' +
      (i + 1) +
      '" title="Kéo để đổi thứ tự"' +
      (pr.steps.length < 2 ? ' disabled' : '') +
      '>⋮⋮</button><button type="button" class="wsn" style="' +
      stStyle(pr, i) +
      '" data-act="stColor" data-proc="' +
      pid +
      '" data-k="' +
      i +
      '" title="Đổi màu bước ' +
      (i + 1) +
      '" aria-label="Đổi màu bước ' +
      (i + 1) +
      '">' +
      (i + 1) +
      '</button></span></td><td><input class="pin" value="' +
      esc(x.title) +
      '" placeholder="Tên bước ' +
      (i + 1) +
      '" data-ptitle="' +
      esc(x.id) +
      '" data-proc="' +
      pid +
      '" aria-label="Tên bước ' +
      (i + 1) +
      '"><textarea class="pin pdet" rows="3" placeholder="Cách thực hiện, mỗi dòng một thao tác" data-pdetail="' +
      esc(x.id) +
      '" data-proc="' +
      pid +
      '" aria-label="Cách thực hiện bước ' +
      (i + 1) +
      '">' +
      esc(x.detail || '') +
      '</textarea></td>' +
      own +
      '<td class="pc"><div class="pc-n"><b>' +
      done +
      '/' +
      here +
      '</b> <span>xong</span></div><div class="pc-bar" aria-hidden="true"><i style="width:' +
      (here ? Math.round((done / here) * 100) : 0) +
      '%"></i></div><small>' +
      data +
      ' có số liệu</small></td><td class="pa">' +
      '<button type="button" ' +
      xClass() +
      ' data-act="pstepUp" data-proc="' +
      pid +
      '" data-ps="' +
      esc(x.id) +
      '" aria-label="Đưa bước ' +
      (i + 1) +
      ' lên"' +
      (i < 1 ? ' disabled' : '') +
      '>' +
      iconSvg('right', { style: 'transform:rotate(-90deg)' }) +
      '</button>' +
      '<button type="button" ' +
      xClass() +
      ' data-act="pstepDown" data-proc="' +
      pid +
      '" data-ps="' +
      esc(x.id) +
      '" aria-label="Đưa bước ' +
      (i + 1) +
      ' xuống"' +
      (i >= pr.steps.length - 1 ? ' disabled' : '') +
      '>' +
      iconSvg('right', { style: 'transform:rotate(90deg)' }) +
      '</button>' +
      '<button type="button" ' +
      xClass('dg') +
      ' data-act="pstepDel" data-proc="' +
      pid +
      '" data-ps="' +
      esc(x.id) +
      '" aria-label="Xóa bước ' +
      (i + 1) +
      '"' +
      (pr.steps.length < 2 ? ' disabled' : '') +
      '>' +
      iconSvg('trash') +
      '</button></td></tr>';
    if (procAsk && procAsk.proc === pr.id && procAsk.ps === x.id)
      h +=
        '<tr class="pask"><td colspan="' +
        5 +
        '" role="alert"><b>Xóa bước ' +
        (i + 1) +
        (x.title ? ' · ' + esc(x.title) : '') +
        '?</b> ' +
        (data
          ? data +
            ' trong ' +
            sm.length +
            ' lần thử đã có số liệu và sẽ bị xóa. Có thể hoàn tác ngay sau đó.'
          : 'Chưa có lần thử nào có số liệu. Có thể hoàn tác ngay sau đó.') +
        ' <button type="button" ' +
        btnClass(['dg']) +
        ' data-act="pstepDelOk" data-proc="' +
        pid +
        '" data-ps="' +
        esc(x.id) +
        '">Xóa bước</button> <button type="button" ' +
        btnClass() +
        ' data-act="pstepDelNo">Hủy</button></td></tr>';
  });
  h +=
    '</tbody></table></div><div class="prow"><button type="button" ' +
    btnClass(['pri']) +
    ' data-act="pstepAdd" data-proc="' +
    pid +
    '">' +
    iconSvg('plus') +
    'Thêm bước</button>' +
    stepFieldsButton(p, pr) +
    '<button type="button" ' +
    btnClass() +
    ' data-act="impFile" data-proc="' +
    pid +
    '">' +
    iconSvg('upload') +
    'Nhập từ file</button><button type="button" ' +
    btnClass() +
    ' data-act="impPaste" data-proc="' +
    pid +
    '">' +
    iconSvg('paste') +
    'Dán văn bản</button><input type="file" hidden data-impfile accept=".docx,.txt,.md,.csv,.text"></div></div>';
  return h;
}
function vWorkspaceCrumb() {
  crumb(['Team']);
}

export { wsDock, procPanel, vProcess, vWorkspaceCrumb };
