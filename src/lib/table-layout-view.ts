// The experiments table drawn by a person's own layout (specs/table-layout, step 3). No DOM, no I/O: it takes
// the cells the table already draws and returns them in the layout's order with its look.
// Every value written into a style here comes from a parsed layout: a number or a six-digit color (C4).

import {
  arrangeColumns,
  textOn,
  type ColumnStyle,
  type Layout,
  type TableColumn,
} from './table-layout.js';

/** Width of each column in the default table, in px. A field column is 112. */
export const DEFAULT_WIDTH = {
  sample_id: 90,
  method: 176,
  chemicals: 264,
  concentration: 152,
  condition: 184,
  result: 184,
  images: 136,
  note: 160,
};
const FIELD_WIDTH = 112;

export type OwnColumn = TableColumn & {
  /** The header of the default table, drawn when the layout gives no other name. */
  head: string;
};
export interface OwnTable {
  /** Extra classes and attributes of `<table class="lab …">`. */
  className: string;
  style: string;
  colgroup: string;
  head: string;
  span: number;
  /** Cells of one row, given in the order of `columns`. */
  row(cells: string[]): string;
}

const esc = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function tableStyle({ padding, size, background, header }: Layout['table']): string[] {
  const css: string[] = [];
  if (padding !== undefined) css.push(`--tl-pad:${padding}px`);
  // The same steps between the three sizes as the default table (11.2, 10.4, 9.6).
  if (size !== undefined)
    css.push(`--tb-head:${size + 0.8}px`, `--tb-body:${size}px`, `--tb-meta:${size - 0.8}px`);
  if (background) css.push(`--tl-bg:${background}`, `--tl-fg:${textOn(background)}`);
  if (header) css.push(`--tl-head:${header}`, `--tl-headfg:${textOn(header)}`);
  return css;
}

/**
 * `columns` comes in the order of the default table; `zoom` is in percent. While editing, `headOf` draws each
 * header around the one it replaces; `at` is the column's place in `columns`.
 */
export function ownTable(
  layout: Layout,
  columns: readonly OwnColumn[],
  zoom: number,
  headOf?: (th: string, at: number) => string,
): OwnTable {
  const placed = arrangeColumns(layout, columns);
  const at = placed.map((p) => columns.indexOf(p.column));
  const width = (c: OwnColumn, s: ColumnStyle) =>
    s.width ?? ('id' in c ? DEFAULT_WIDTH[c.id] : FIELD_WIDTH);
  const total = placed.reduce((sum, p) => sum + width(p.column, p.style), 0);
  // A chosen width is kept as typed; without one the table fills the page, as the default table does.
  const fixed = placed.some((p) => p.style.width !== undefined);
  const { table } = layout;
  const align = (s: ColumnStyle) => (s.align ? ` data-al="${s.align}"` : '');

  return {
    className: [
      'own',
      table.padding !== undefined && 'tl-pad',
      table.background && 'tl-bg',
      table.header && 'tl-head',
      table.lines && table.lines !== 'all' && `tl-${table.lines}`,
    ]
      .filter(Boolean)
      .join(' '),
    style: [
      ...tableStyle(table),
      `width:${fixed ? `${total}px` : '100%'}`,
      `min-width:${total}px`,
      ...(zoom !== 100 ? [`zoom:${zoom / 100}`] : []),
    ].join(';'),
    colgroup:
      '<colgroup>' +
      placed.map((p) => `<col style="width:${width(p.column, p.style)}px">`).join('') +
      '</colgroup>',
    head: placed
      .map(({ column, style }, n) => {
        const draw = (th: string) => (headOf ? headOf(th, at[n]!) : th);
        const tag = 'id' in column && column.id === 'sample_id' ? '<th class="nar">' : '<th>';
        if (style.label === undefined || !('id' in column))
          return draw(column.head.replace(/^<th/, `<th${align(style)}`));
        // The user's own name is never translated; the column's real name shows on hover (R6).
        const real = column.head.replace(/<[^>]*>/g, '');
        return draw(
          tag.replace('<th', `<th translate="no"${align(style)}`) +
            `<span title="${real}">${esc(style.label)}</span></th>`,
        );
      })
      .join(''),
    span: placed.length,
    row: (cells) =>
      placed
        .map(({ column, style }, n) => {
          const cell = cells[at[n]!]!;
          const open = cell.indexOf('>') + 1;
          const tag = cell.slice(0, open).replace(/^<td/, `<td${align(style)}`);
          // The sample code cell is pinned to the left edge and keeps its own shape.
          if ('id' in column && column.id === 'sample_id') return tag + cell.slice(open);
          return `${tag}<div class="tlc">${cell.slice(open, -'</td>'.length)}</div></td>`;
        })
        .join(''),
  };
}
