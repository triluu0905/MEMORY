import type { Scene, Flow } from './layout.js';
import type { History } from './model.js';
import type { EditText, ViewInput, ViewText } from './view-types.js';

// What the parts of the flowchart panel share: one mutable state and the functions of the shell.

/** One box, one arrow, or nothing. */
export type Selection = { kind: 'node' | 'edge'; id: string } | null;

export interface ViewState {
  flow: Flow;
  selection: Selection;
  /** Two or more boxes picked together (Shift+click, Shift+drag, Cmd/Ctrl+A). Empty when one box or none is picked. */
  marked: Set<string>;
  scene: Scene;
  svg: SVGSVGElement | null;
  view: { x: number; y: number; scale: number };
  /** True while a side-panel text box has an edit that is already in the undo history. */
  textDirty: boolean;
  /** The title editor open over a box, if any. */
  inline: { id: string; area: HTMLTextAreaElement; dirty: boolean } | null;
}

export interface FlowCore {
  input: ViewInput;
  text: ViewText;
  tx: EditText;
  editing: boolean;
  s: ViewState;
  stage: HTMLElement;
  side: HTMLElement;
  msg: HTMLElement;
  panel: HTMLElement;
  history: History;
  redraw: () => void;
  updateNote: () => void;
  persist: () => void;
  apply: () => void;
  fitView: () => void;
  size: () => { w: number; h: number };
  toWorld: (clientX: number, clientY: number) => { x: number; y: number };
  zoomAt: (px: number, py: number, factor: number) => void;
  /** Set by the side panel part. */
  renderSide: () => void;
  /** Set by the title editor part. */
  placeInline: () => void;
}
