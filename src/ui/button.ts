import { iconSvg } from './icon.js';

/** Every action button gets its classes here, so a new variant cannot appear by typing a class name.
    btn: a button with a label. x: close or a borderless action in a table row or dialog header. An
    icon-only button with a border is btnClass(['sm', 'icon']). Buttons that are really tabs, chips, cards or menu rows keep their own class. */
export type BtnMod = 'pri' | 'dg' | 'cy' | 'sm' | 'icon';

const join = (...names: string[]) => names.filter(Boolean).join(' ');

/** For element.className. hook: a layout or script class, never a look. */
export const btnNames = (mods: BtnMod[] = [], hook = '') => join('btn', ...mods, hook);
export const btnClass = (mods: BtnMod[] = [], hook = '') => 'class="' + btnNames(mods, hook) + '"';
export const xClass = (hook = '') => 'class="' + join('x', hook) + '"';

/** The "+" that adds something inside a table cell: one look in every column. Never draw a second
    one. attrs: the data-act and data-* that the event handlers read. */
export const addSlot = (attrs: string, label: string) =>
  '<button type="button" class="addslot" ' +
  attrs +
  ' title="' +
  label +
  '" aria-label="' +
  label +
  '">' +
  iconSvg('plus') +
  '</button>';
