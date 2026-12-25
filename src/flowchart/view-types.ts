import type { Flow, Labels } from './layout.js';
import type { ModelError } from './model.js';

// Words and options the flowchart panel receives from the workspace.

export interface EditText {
  addStart: string;
  addStep: string;
  addProduct: string;
  undo: string;
  redo: string;
  emptyHint: string;
  selectHint: string;
  nodeTitle: string;
  params: string;
  equip: string;
  connectTo: string;
  connectNone: string;
  size: string;
  smaller: string;
  larger: string;
  textSize: string;
  textSmaller: string;
  textLarger: string;
  shortcutsTitle: string;
  shortcuts: ReadonlyArray<readonly [string, string]>;
  outgoing: string;
  noExits: string;
  autoLayout: string;
  alignColumn: string;
  groupSelected: string;
  deleteNode: string;
  deleteEdge: string;
  swap: string;
  resetRoute: string;
  routeHint: string;
  side: string;
  errors: Record<ModelError, string>;
}
export interface ViewText {
  title: string;
  sample: string;
  close: string;
  fit: string;
  zoomIn: string;
  zoomOut: string;
  png: string;
  pdf: string;
  empty: string;
  damaged: string;
  emptyExport: string;
  desktopOnly: string;
  exportFailed: string;
  canvas: string;
  labels: Labels;
  edit: EditText;
}
export interface Editable {
  /** Called with the new flow after every change, or null when no node is left. */
  onChange: (flow: Flow | null) => void;
  /** Listen to save status while the panel is open. Returns a function that stops listening. */
  subscribeStatus: (listener: (message: string, failed?: boolean) => void) => () => void;
}
export interface ViewInput {
  code: string;
  flow: unknown;
  narrow: boolean;
  text: ViewText;
  onClose?: () => void;
  toast: (message: string) => void;
  editable?: Editable;
  /** Color (#RRGGBB) of a process step, or null for the default look. */
  stepColor?: (stepId: string) => string | null;
  /** Draw inside this element instead of a modal panel: no overlay, no close button, no Escape handler. */
  mount?: HTMLElement;
}
