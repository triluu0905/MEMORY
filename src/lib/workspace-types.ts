// Shape of the workspace document (`workspaces.data`), as the browser holds it in `S` (src/workspace/core/state.ts).
// Canonical diagram: Memory ERD, layer 2. Fields marked optional may be missing in old data; state.ts fills the rest on load.
// Types only, no runtime code. Nested objects that are still read loosely stay `any` until their owners are typed.

export type ISODate = string; // YYYY-MM-DD

export interface ChemicalUse {
  id: string;
  name: string;
  amount: string;
  unit: string;
  masterId?: string | null;
}

/** A number field the user added to a procedure step (specs/step-fields, D-74). `id` survives a rename. */
export interface StepField {
  id: string;
  name: string;
  unit: string;
  /** Missing means in use. */
  hidden?: boolean;
}

/** The text typed in a field, as typed. A blank field has no entry. */
export interface FieldValue {
  v: string;
}

/** One sample's trial of process step `i` (D-21). `skip: true` means the sample is not at that step (D-61, D-62). */
export interface TrialStep {
  id: string;
  procText: string;
  procFile: any;
  chems: ChemicalUse[];
  cond: Record<string, any>;
  res: Record<string, any>;
  /** Values of the step's own fields, by field id. Use src/lib/step-fields.ts to read and write. */
  values?: Record<string, FieldValue>;
  images: any[];
  note: string;
  date?: ISODate;
  done?: any;
  skip?: boolean;
  /** Last edit time, ms since epoch. */
  upd?: number;
  /** Pinned to the Output tab: which parts to show (1 or 0), a memo, and the pin time. */
  out?: { on: boolean; f: Record<string, number>; memo: string; t: number };
}

export interface Sample {
  id: string;
  code: string;
  processId: string;
  date: ISODate;
  steps: TrialStep[];
}

export interface ProcessStep {
  id: string;
  title: string;
  detail?: string;
  assigneeIds: string[];
  due: ISODate | null;
  taskNote: string;
  color?: string;
  /** The user's own fields, in column order. Missing means none. */
  fields?: StepField[];
  /** Old data only: one owner, read as the one assignee and then removed on load (D-51). */
  ownerId?: string;
}

export interface Process {
  id: string;
  name: string;
  steps: ProcessStep[];
  flow?: any;
  /** General note for the whole process. */
  note?: string;
  /** File name of the document the steps were imported from. */
  srcName?: string;
}

export interface FreeFlow {
  id: string;
  name: string;
  flow?: any;
}

/** Output tab settings: every step or only pinned ones, and which columns show (1 or 0). */
export interface OutputConfig {
  mode: 'all' | 'pin';
  cols: Record<string, number>;
}

export interface Project {
  id: string;
  name: string;
  status: 'running' | 'done' | string;
  /** Time the project was marked done, ms since epoch. Missing on a project marked done before 2027-01. */
  finished?: number;
  purpose: string;
  updated: ISODate;
  /** Time the project was archived, ms since epoch. Missing or 0 means not archived. */
  archived?: number;
  children: Project[];
  samples: Sample[];
  processes: Process[];
  flows: FreeFlow[];
  analyses?: any[];
  trash?: any[];
  outCfg?: OutputConfig;
}

export interface WorkspaceUser {
  name: string;
  email: string;
  lab: string;
  language: 'vi' | 'en';
  username?: string;
}

/** View settings kept with the document so they survive a reload. */
export interface OpenState {
  tree?: boolean;
  wsTools?: boolean;
  wsView?: 'sum' | 'full';
  wsDense?: boolean;
  wsZoom?: number;
  wsHide?: string[];
  wspPos?: 'top' | 'right' | 'left' | 'hide';
  wspW?: number;
  outSel?: Record<string, any>;
  archQ?: string;
  trashKind?: string;
  trashProj?: string;
  trashQ?: string;
}

export interface LogEntry {
  t: number;
  m: string;
  p?: string | null;
}

/** Calculator state: chosen tab per calculator, inputs, output units, history, then the special panels. */
export interface CalcState {
  t: Record<string, any>;
  v: Record<string, any>;
  ou: Record<string, any>;
  h: any[];
  ph?: Record<string, any>; // pH panel inputs and mode
  bal?: { eq?: string; [key: string]: any }; // equation balancer
  mm?: string; // molar mass formula
  uc?: Record<string, any>; // unit converter: dimension and units
}

export interface WorkspaceData {
  user: WorkspaceUser;
  projects: Project[];
  charts: any[];
  open: OpenState;
  log: LogEntry[];
  weekly: number[];
  calc?: CalcState;
  lastP?: string | null;
}
