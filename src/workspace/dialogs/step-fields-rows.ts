import { FIELD_NAME_MAX, FIELD_UNIT_MAX, FIELDS_MAX } from '../../lib/step-fields';
import type { FieldError, SharedField } from '../../lib/step-fields';
import { btnClass } from '../../ui/button';
import { iptClass } from '../../ui/field';
import { iconSvg } from '../../ui/icon';
import { esc } from '../core/util';

/** Rows and messages of the "Trường của mọi bước" dialog (step-fields.ts). HTML only, no state. */

export const ERRORS: Record<FieldError, string> = {
  full: 'Mỗi bước tối đa ' + FIELDS_MAX + ' trường, tính cả trường đã ẩn',
  missing: 'Trường này không còn',
  'name-empty': 'Nhập tên trường',
  'name-long': 'Tên trường tối đa ' + FIELD_NAME_MAX + ' ký tự',
  'name-taken': 'Đã có trường cùng tên, kể cả trường đã ẩn',
  'unit-long': 'Đơn vị tối đa ' + FIELD_UNIT_MAX + ' ký tự',
  'unit-locked': 'Đơn vị bị khóa vì trường đã có giá trị',
  'in-use': 'Trường đã có giá trị nên chỉ ẩn được',
};

const countText = (n: number) =>
  '<span class="sfcount">' + (n ? n + ' giá trị' : 'chưa có') + '</span>';
export const button = (act: string, label: string, mark: string) =>
  '<button type="button" ' +
  btnClass(['sm']) +
  ' data-sf="' +
  act +
  '">' +
  iconSvg(mark) +
  label +
  '</button>';

/** `part` names the steps that have the field when some do not. */
export function rowHtml(
  field: { id: string; name: string; unit: string },
  count: number,
  part = '',
): string {
  const locked = count > 0;
  return (
    '<div class="sfrow" data-id="' +
    esc(field.id) +
    '"><button type="button" class="sfgrip" data-sf="grip">⋮⋮</button>' +
    '<input ' +
    iptClass('sfname') +
    ' translate="no" value="' +
    esc(field.name) +
    '" placeholder="Tên trường" autocomplete="off">' +
    '<input ' +
    iptClass('sfunit') +
    ' translate="no" value="' +
    esc(field.unit) +
    '" placeholder="Đơn vị" autocomplete="off"' +
    (locked ? ' readonly title="' + ERRORS['unit-locked'] + '"' : '') +
    '>' +
    countText(count) +
    (locked ? button('hide', 'Ẩn', 'eye-off') : button('del', 'Xóa', 'trash')) +
    (part ? '<small class="sfpart">' + part + '</small>' : '') +
    '<small class="sferr" role="alert" hidden></small></div>'
  );
}

export function hiddenHtml(field: SharedField, count: number): string {
  return (
    '<li data-id="' +
    esc(field.id) +
    '"><span class="sfold" translate="no"><b>' +
    esc(field.name) +
    '</b>' +
    (field.unit ? '<i>' + esc(field.unit) + '</i>' : '') +
    '</span>' +
    countText(count) +
    (count ? '' : button('del', 'Xóa', 'trash')) +
    '<button type="button" ' +
    btnClass(['sm']) +
    ' data-sf="show">Hiện lại</button></li>'
  );
}
