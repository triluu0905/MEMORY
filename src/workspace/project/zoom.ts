// Zoom of the experiments tables and its toolbar control.
import { S } from '../core/state';

export function wsZoom(): number {
  var z = Number(S.open.wsZoom);
  return z >= 60 && z <= 200 ? z : 100;
}
export function zoomCtl() {
  var z = wsZoom();
  return (
    '<div class="seg" role="group" aria-label="Thu phóng bảng"><button type="button" class="icn" data-act="wsZoom" data-d="-1" title="Thu nhỏ bảng" aria-label="Thu nhỏ bảng"' +
    (z <= 60 ? ' disabled' : '') +
    '>−</button><button type="button" class="zv" data-act="wsZoom" data-d="0" title="Về 100%" aria-label="Về 100%">' +
    z +
    '%</button><button type="button" class="icn" data-act="wsZoom" data-d="1" title="Phóng to bảng" aria-label="Phóng to bảng"' +
    (z >= 200 ? ' disabled' : '') +
    '>+</button></div>'
  );
}
