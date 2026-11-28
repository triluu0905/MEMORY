// Pure flowchart editing rules (tier C). No DOM, so the server test build can check them
// against the server's own validator. Every operation returns a new flow and never changes its input.
import { STEP_W, DIAMOND_W } from './layout.js';
import type { Flow, FlowEdge, FlowNode, NodeType } from './layout.js';

export const EDIT_LIMITS = { nodes: 60, edges: 120, text: 500, undo: 30, coordinate: 100000 } as const;

export type ModelError = 'node-limit' | 'edge-limit' | 'self' | 'duplicate' | 'decision-full' | 'product-exit' | 'missing';
export type Result = { ok: true; flow: Flow; id?: string } | { ok: false; error: ModelError };
export type TextField = 'title' | 'params' | 'equip';

export function emptyFlow(): Flow { return { v: 1, nodes: [], edges: [] }; }

export function cloneFlow(flow: Flow): Flow {
  return { v: 1, nodes: flow.nodes.map(n => ({ ...n })), edges: flow.edges.map(e => ({ ...e })) };
}

function clamp(n: number): number {
  const v = Number.isFinite(n) ? Math.round(n) : 0;
  return Math.max(-EDIT_LIMITS.coordinate, Math.min(EDIT_LIMITS.coordinate, v));
}

/** Next unused id such as n7 or e12. Ids stay plain tokens, as the server requires. */
export function newId(prefix: 'n' | 'e', used: Iterable<string>): string {
  const taken = new Set(used);
  let max = 0;
  for (const id of taken) {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  let k = max + 1;
  while (taken.has(prefix + k)) k++;
  return prefix + k;
}

export function addNode(flow: Flow, type: NodeType, x: number, y: number): Result {
  if (flow.nodes.length >= EDIT_LIMITS.nodes) return { ok: false, error: 'node-limit' };
  const next = cloneFlow(flow);
  const id = newId('n', next.nodes.map(n => n.id));
  next.nodes.push({ id, type, x: clamp(x), y: clamp(y), title: '', params: '', equip: '' });
  return { ok: true, flow: next, id };
}

export function moveNode(flow: Flow, id: string, x: number, y: number): Result {
  if (!flow.nodes.some(n => n.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  const node = next.nodes.find(n => n.id === id) as FlowNode;
  node.x = clamp(x);
  node.y = clamp(y);
  return { ok: true, flow: next };
}

/** Box width limits by type. The height follows the text, so only the width is stored (as `w`). */
export function widthRange(type: NodeType): { def: number; min: number; max: number } {
  return type === 'step' ? { def: STEP_W, min: 140, max: 440 } : { def: DIAMOND_W, min: 180, max: 520 };
}
export function widthOfNode(n: FlowNode): number {
  const r = widthRange(n.type);
  return typeof n.w === 'number' && n.w >= r.min && n.w <= r.max ? n.w : r.def;
}

/** Make a box wider or narrower by about 15% per step, clamped to its type's range. */
export function resizeNode(flow: Flow, id: string, direction: 1 | -1): Result {
  const node = flow.nodes.find(n => n.id === id);
  if (!node) return { ok: false, error: 'missing' };
  const r = widthRange(node.type);
  const w = Math.round(Math.min(r.max, Math.max(r.min, widthOfNode(node) * (direction > 0 ? 1.15 : 1 / 1.15))));
  const next = cloneFlow(flow);
  (next.nodes.find(n => n.id === id) as FlowNode).w = w;
  return { ok: true, flow: next };
}

/** Draw an arrow. From a decision the first exit is "yes", the second is "no". */
export function connect(flow: Flow, fromId: string, toId: string): Result {
  const from = flow.nodes.find(n => n.id === fromId), to = flow.nodes.find(n => n.id === toId);
  if (!from || !to) return { ok: false, error: 'missing' };
  if (fromId === toId) return { ok: false, error: 'self' };
  if (from.type === 'product') return { ok: false, error: 'product-exit' };
  if (flow.edges.some(e => e.fromId === fromId && e.toId === toId)) return { ok: false, error: 'duplicate' };
  if (flow.edges.length >= EDIT_LIMITS.edges) return { ok: false, error: 'edge-limit' };
  let label: FlowEdge['label'] = '';
  if (from.type === 'decision') {
    const used = flow.edges.filter(e => e.fromId === fromId).map(e => e.label);
    if (!used.includes('yes')) label = 'yes';
    else if (!used.includes('no')) label = 'no';
    else return { ok: false, error: 'decision-full' };
  }
  const next = cloneFlow(flow);
  const id = newId('e', next.edges.map(e => e.id));
  next.edges.push({ id, fromId, toId, label });
  return { ok: true, flow: next, id };
}

export function deleteNode(flow: Flow, id: string): Result {
  if (!flow.nodes.some(n => n.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  next.nodes = next.nodes.filter(n => n.id !== id);
  next.edges = next.edges.filter(e => e.fromId !== id && e.toId !== id);
  return { ok: true, flow: next };
}

export function deleteEdge(flow: Flow, id: string): Result {
  if (!flow.edges.some(e => e.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  next.edges = next.edges.filter(e => e.id !== id);
  return { ok: true, flow: next };
}

/** Text is cut at 500 characters. Parameters and equipment exist only on steps. */
export function setText(flow: Flow, id: string, field: TextField, value: string): Result {
  const node = flow.nodes.find(n => n.id === id);
  if (!node) return { ok: false, error: 'missing' };
  if (field !== 'title' && node.type !== 'step') return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  (next.nodes.find(n => n.id === id) as FlowNode)[field] = String(value).slice(0, EDIT_LIMITS.text);
  return { ok: true, flow: next };
}

/** Swap yes and no on a decision exit. If the other exit exists, both swap so labels never repeat. */
export function swapLabel(flow: Flow, edgeId: string): Result {
  const edge = flow.edges.find(e => e.id === edgeId);
  if (!edge || edge.label === '') return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  const flip = (l: FlowEdge['label']): FlowEdge['label'] => (l === 'yes' ? 'no' : 'yes');
  for (const e of next.edges) if (e.fromId === edge.fromId) e.label = flip(e.label);
  return { ok: true, flow: next };
}

/** Undo and redo with a fixed number of steps. Holds whole snapshots, so it cannot drift from the data. */
export class History {
  private past: Flow[] = [];
  private future: Flow[] = [];
  constructor(private readonly limit: number = EDIT_LIMITS.undo) {}

  /** Call with the flow as it was BEFORE a change. A new change clears redo. */
  record(before: Flow): void {
    this.past.push(cloneFlow(before));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }
  undo(current: Flow): Flow | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(cloneFlow(current));
    return prev;
  }
  redo(current: Flow): Flow | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneFlow(current));
    return next;
  }
  /** Drop the newest undo step, used when a text edit is cancelled. */
  discardLast(): void { this.past.pop(); }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }
  get size(): number { return this.past.length; }
}
