/* Single facts the writer can leave out of the report. Unticked keys are kept in XO.hide. */
import { iptClass } from '../../ui/field';
import { esc } from '../core/util';

/** A folding group of the options column. It keeps its open state across redraws. */
function group(key: string, title: string, body: string, open = false) {
  var old = document.querySelector<HTMLDetailsElement>('[data-xg="' + key + '"]');
  return (
    '<details class="xgrp" data-xg="' +
    key +
    '"' +
    ((old ? old.open : open) ? ' open' : '') +
    '><summary>' +
    title +
    '</summary><div>' +
    body +
    '</div></details>'
  );
}

function box(key: string, label: string, hide: string[], note = '') {
  return (
    '<label class="xo"><input type="checkbox" data-xh="' +
    key +
    '"' +
    (hide.includes(key) ? '' : ' checked') +
    '><span><b>' +
    label +
    '</b></span>' +
    (note ? '<small>' + note + '</small>' : '') +
    '</label>'
  );
}

/** The two header facts. The report title always stays. */
function headFields(hide: string[], lab: string) {
  return (
    '<p class="xcap">Đầu trang</p><div class="xfl" role="group" aria-label="Đầu trang">' +
    box('lab', 'Phòng thí nghiệm', hide, lab ? '' : 'Chưa có trong hồ sơ') +
    box('date', 'Ngày lập', hide) +
    '</div>'
  );
}

/** Rows of the information table; CSS hides the ticks while "Thông tin chung" is off.
    The name box stays, because the signature prints it too. */
function infoFields(hide: string[], author: string) {
  return (
    '<div class="xfl xfi" role="group" aria-label="Thông tin chung">' +
    box('author', 'Người thực hiện', hide) +
    '<input ' +
    iptClass() +
    ' data-xt="author" maxlength="120" aria-label="Người thực hiện" placeholder="Người thực hiện" value="' +
    esc(author) +
    '">' +
    box('period', 'Thời gian thí nghiệm', hide) +
    box('count', 'Số mẫu', hide) +
    box('avg', 'Hiệu suất trung bình', hide) +
    '</div>'
  );
}

export { group, headFields, infoFields };
