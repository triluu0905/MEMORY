/** Every sprite icon is drawn here, so size, spin and hiding are written one way. The sprite is
    src/shell/icons.ts. name: with or without the "i-" prefix. */
export type IconOptions = { cls?: string; hidden?: boolean; style?: string };

export const iconSvg = (name: string, { cls, hidden, style }: IconOptions = {}) =>
  '<svg class="i' +
  (cls ? ' ' + cls : '') +
  '"' +
  (hidden ? ' aria-hidden="true"' : '') +
  (style ? ' style="' + style + '"' : '') +
  '><use href="#' +
  (name.startsWith('i-') ? name : 'i-' + name) +
  '"/></svg>';
