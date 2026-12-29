// The controls that edit a person's own table layout (specs/table-layout, screen 1). Every control carries
// data-tlay: view-only and archived projects leave it usable, and a redraw puts the focus back on it.

import { iconSvg } from '../../ui/icon';
import { iptClass, selClass } from '../../ui/field';
import { btnClass } from '../../ui/button';
import { auth } from '../../lib/auth';
import {
  emptyLayout,
  missingFields,
  refKey,
  columnRefOf,
  type Layout,
} from '../../lib/table-layout';
import { DEFAULT_WIDTH, type OwnColumn } from '../../lib/table-layout-view';
import type { Project } from '../../lib/workspace-types';
import { render } from '../core/render';
import { esc } from '../core/util';
import { editing, travelEdit } from './table-layout-store';

/** The columns of the table being edited, as drawn last. Controls name a column by its place here. */
let drawn: OwnColumn[] = [];
export const columnAt = (at: number): OwnColumn | undefined => drawn[at];
export const drawnColumns = () => drawn;

/** Draw again and keep the focus on the same control, or on `fallback` when it is gone or disabled. */
export function repaint(fallback?: string): void {
  const held = (document.activeElement as HTMLElement | null)?.dataset.tlay;
  render();
  for (const name of [held, fallback]) {
    const el = name
      ? document.querySelector<HTMLElement>(`#view [data-tlay="${name}"]:not(:disabled)`)
      : null;
    if (el) return el.focus({ preventScroll: true });
  }
}

export function travelLayout(back: boolean): void {
  travelEdit(back);
  repaint(back ? 'redo' : 'undo');
}

/** Columns the layout hides, leaving out fields this project no longer has (R5, R7). */
export function hiddenCount(p: Project, layout: Layout): number {
  const gone = missingFields(
    { ...emptyLayout(), hide: layout.hide },
    p.processes.flatMap((pr) => pr.steps),
  );
  return layout.hide.length - gone.length;
}

/** The lines in "Tùy chỉnh". */
export function layoutButtons(own: boolean): string {
  if (!auth.features().tableLayout) return '';
  return (
    '<div class="tlopen"><button type="button" ' +
    btnClass(['sm']) +
    ' data-act="tlayOpen" data-tlay="open">' +
    iconSvg('edit') +
    'Chỉnh bố cục</button>' +
    (own
      ? '<button type="button" ' +
        btnClass(['sm']) +
        ' data-act="tlayReset" data-tlay="reset">' +
        iconSvg('reset') +
        'Về mặc định</button>'
      : '') +
    '</div>'
  );
}

/** A column's own name, as markup that is already safe: the default header without its tags. */
function realName(column: OwnColumn): string {
  if (!('id' in column)) return esc(column.unit ? `${column.name} (${column.unit})` : column.name);
  return column.head.replace(/<[^>]*>/g, '');
}
/** A field's name is the user's text, so it is never translated (C3). */
const keep = (column: OwnColumn) => ('id' in column ? '' : ' translate="no"');
const fixed = (column: OwnColumn) => refKey(columnRefOf(column)) === 'sample_id';

/** A header while editing: pick or drag the column, or move it with the arrows. */
export function editHead(columns: OwnColumn[]) {
  return (th: string, at: number): string => {
    const column = columns[at]!;
    const open = th.indexOf('>') + 1;
    const inner = th.slice(open, -'</th>'.length);
    const move = (dir: -1 | 1, label: string, icon: string) =>
      `<button type="button" ${btnClass(['sm', 'icon'])} data-act="tlayMove" data-c="${at}" data-d="${dir}" data-tlay="${dir < 0 ? 'left' : 'right'}-${at}" aria-label="${label}" title="${label}">${iconSvg(icon)}</button>`;
    return (
      th.slice(0, open) +
      `<div class="tlh"><button type="button" class="tlh-n" data-act="tlaySel" data-c="${at}" data-tlay="sel-${at}" aria-pressed="${editing()?.picked === at}"${fixed(column) ? '' : ' draggable="true"'}>` +
      (fixed(column) ? '' : '<i aria-hidden="true">⠿</i>') +
      inner +
      '</button>' +
      (fixed(column)
        ? ''
        : '<span class="tlh-m">' +
          move(-1, 'Chuyển cột sang trái', 'i-left') +
          move(1, 'Chuyển cột sang phải', 'i-right') +
          '</span>') +
      '</div></th>'
    );
  };
}

const button = (act: string, name: string, text: string, more = '') =>
  `<button type="button" ${btnClass(['sm'])} data-act="${act}" data-tlay="${name}"${more}>${text}</button>`;

const option = (value: string, text: string, chosen: string) =>
  `<option value="${value}"${value === chosen ? ' selected' : ''}>${text}</option>`;

function number(name: string, label: string, value: number | undefined, range: string): string {
  return `<label class="tlf"><span>${label}</span><input ${iptClass('tlnum')} type="number" inputmode="numeric" ${range} data-tlay="${name}" value="${value ?? ''}" placeholder="–"></label>`;
}

function color(key: 'background' | 'header', label: string, value: string | undefined): string {
  return (
    `<span class="tlf"><label><span>${label}</span><input type="color" class="tlcolor${value ? '' : ' unset'}" data-tlay="${key}" value="${value ?? '#ffffff'}"></label>` +
    (value
      ? `<button type="button" ${btnClass(['sm', 'icon'])} data-act="tlayClear" data-k="${key}" data-tlay="clear-${key}" aria-label="Màu mặc định" title="Màu mặc định">${iconSvg('x')}</button>`
      : '') +
    '</span>'
  );
}

/** Settings of the column picked in the header. */
function columnRow(layout: Layout, at: number): string {
  const column = drawn[at];
  if (!column) return '';
  const key = refKey(columnRefOf(column));
  if (layout.hide.some((ref) => refKey(ref) === key)) return '';
  const style = layout.styles.find((s) => refKey(s.column) === key)?.style ?? {};
  const width = style.width ?? ('id' in column ? DEFAULT_WIDTH[column.id] : 112);
  return (
    `<div class="tlrow"><span class="wtl">Cột <b${keep(column)}>${realName(column)}</b></span>` +
    ('id' in column
      ? `<label class="tlf"><span>Tên</span><input ${iptClass('tlname')} type="text" maxlength="60" translate="no" data-tlay="label" value="${esc(style.label ?? '')}" placeholder="${realName(column)}"></label>`
      : '') +
    number('width', 'Rộng', width, 'min="60" max="400"') +
    '<label class="tlf"><span>Căn</span><select data-menu="1" ' +
    selClass() +
    ' id="tlAlign" data-tlay="align">' +
    option('', 'Mặc định', style.align ?? '') +
    option('left', 'Trái', style.align ?? '') +
    option('center', 'Giữa', style.align ?? '') +
    option('right', 'Phải', style.align ?? '') +
    '</select></label>' +
    (fixed(column)
      ? ''
      : button('tlayHide', 'hide', iconSvg('eye-off') + 'Ẩn cột', ` data-c="${at}"`)) +
    '</div>'
  );
}

/** The bar that replaces the table's toolbar while editing. */
export function editBar(
  p: Project,
  columns: OwnColumn[],
  edit: NonNullable<ReturnType<typeof editing>>,
): string {
  drawn = columns;
  const { table } = edit.now;
  const hiddenKeys = new Set(edit.now.hide.map(refKey));
  const chips = columns
    .map((column, at) =>
      hiddenKeys.has(refKey(columnRefOf(column)))
        ? button(
            'tlayShow',
            `show-${at}`,
            `<span${keep(column)}>${realName(column)}</span>${iconSvg('plus')}`,
            ` data-c="${at}"`,
          )
        : '',
    )
    .join('');
  return (
    `<div class="tlbar" role="group" aria-label="Chỉnh bố cục bảng" data-pid="${esc(p.id)}">` +
    '<div class="tlrow"><b class="tltitle">Đang chỉnh bố cục</b>' +
    button(
      'tlayUndo',
      'undo',
      '↶',
      ` aria-label="Hoàn tác" title="Hoàn tác"${edit.past.length ? '' : ' disabled'}`,
    ) +
    button(
      'tlayRedo',
      'redo',
      '↷',
      ` aria-label="Làm lại" title="Làm lại"${edit.future.length ? '' : ' disabled'}`,
    ) +
    '<span class="sp"></span>' +
    button('tlayCancel', 'cancel', iconSvg('x') + 'Hủy') +
    '<button type="button" ' +
    btnClass(['sm', 'pri']) +
    ' data-act="tlayDone" data-tlay="done">' +
    iconSvg('check') +
    'Xong</button></div>' +
    '<div class="tlrow"><span class="wtl">Cả bảng</span>' +
    number('padding', 'Lề trong', table.padding, 'min="0" max="32"') +
    number('size', 'Cỡ chữ', table.size, 'min="10" max="22"') +
    color('background', 'Nền', table.background) +
    color('header', 'Tiêu đề', table.header) +
    '<label class="tlf"><span>Kẻ</span><select data-menu="1" ' +
    selClass() +
    ' id="tlLines" data-tlay="lines">' +
    option('all', 'Tất cả', table.lines ?? 'all') +
    option('rows', 'Theo hàng', table.lines ?? 'all') +
    option('none', 'Không kẻ', table.lines ?? 'all') +
    '</select></label></div>' +
    (edit.picked === null ? '' : columnRow(edit.now, edit.picked)) +
    (chips ? `<div class="tlrow"><span class="wtl">Cột đang ẩn</span>${chips}</div>` : '') +
    '</div>'
  );
}
