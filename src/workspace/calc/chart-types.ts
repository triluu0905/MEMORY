// Shapes shared by the chart engine, plot renderer and chart screen.
/** A data-table cell as typed or seeded. */
export type Cell = string | number;
export type Row = Cell[];
/** One plotted point: `e` is the error bar (SD), `lab` a point label. */
export type Pt = { x: number; y: number; e?: number; lab?: Cell };
export type Fn = (x: number) => number;
/** A chart template: which engine runs it, plus the labels the engine reads. */
export interface Tpl {
  eng: string;
  grp: string;
  sym: string;
  name: string;
  desc: string;
  std?: string;
  cu?: string;
  wl?: string;
  ru?: string;
  order?: number;
}
export interface ChartTable {
  k: string;
  name: string;
  cols: string[][];
  dyn?: boolean;
}
/** A saved chart in `S.charts`. `set` holds the display settings from `defSet`. */
export interface Chart {
  id: string;
  tpl: string;
  name: string;
  project: string | null;
  params: Record<string, any>;
  data: Record<string, Row[]>;
  set: Record<string, any>;
  updated: number;
}
/** Turns a chart's data into series, fitted curves, equations and a result block. */
export interface Engine {
  tables(ch?: Chart | null): ChartTable[];
  seed(id: string): Record<string, Row[]>;
  pseed?(id: string): Record<string, any>;
  run(ch: Chart, t: Tpl): PlotOut;
  params?: string[][];
}
/** One series as an engine returns it. `ci` picks a palette color, `noLine` draws dots only. */
export interface Series {
  name: string;
  pts: Pt[];
  marker?: string;
  ci?: number;
  noLine?: boolean;
}
/** What `Engine.run` returns: axes, series, fitted curves and the result HTML. */
export interface PlotOut {
  xl: string;
  yl: string;
  series: Series[];
  fits: { f: Fn; s: number; name: string }[];
  eq: string[];
  ann: { x: number; y: number; lab: string }[];
  hl?: { y: number; lab: string }[];
  cats?: Cell[] | null;
  res?: string;
}
