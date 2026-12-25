// Pure flowchart editing rules (tier C). No DOM, so the server test build can check them
// against the server's own validator. Every operation returns a new flow and never changes its input.
import { STEP_W, DIAMOND_W, fontOf, FS_MIN, FS_MAX } from './layout.js';
import type { Flow, FlowEdge, FlowNode, NodeType } from './layout.js';

export const EDIT_LIMITS = {
  nodes: 60,
  edges: 120,
  text: 500,
  undo: 30,
  coordinate: 100000,
} as const;

export type ModelError =
  | 'node-limit'
  | 'edge-limit'
  | 'self'
  | 'duplicate'
  | 'decision-full'
  | 'product-exit'
  | 'missing';
export type Result =
  | { ok: true; flow: Flow; id?: string; ids?: string[] }
  | { ok: false; error: ModelError };
export type TextField = 'title' | 'params' | 'equip';

export function emptyFlow(): Flow {
  return { v: 1, nodes: [], edges: [] };
}

export function cloneFlow(flow: Flow): Flow {
  return {
    v: 1,
    nodes: flow.nodes.map((n) => ({ ...n })),
    edges: flow.edges.map((e) => ({ ...e })),
  };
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

/**
 * Put boxes in one column (same centre x), so the arrows between them run straight.
 * With two or more `ids`: every one moves to the x of the topmost. Otherwise each box that is the only target of a
 * box with a single exit moves under that box, top to bottom, so chains straighten and branches stay apart.
 * Only x changes. Dragged routes of the moved boxes are reset.
 */
export function alignColumn(flow: Flow, ids?: Iterable<string>): Result {
  const next = cloneFlow(flow);
  const byId = new Map(next.nodes.map((n) => [n.id, n] as const));
  const picked = ids ? next.nodes.filter((n) => new Set(ids).has(n.id)) : [];
  const moved = new Set<string>();
  if (picked.length > 1) {
    const top = [...picked].sort((a, b) => a.y - b.y || a.x - b.x)[0];
    for (const n of picked)
      if (n.x !== top.x) {
        n.x = top.x;
        moved.add(n.id);
      }
  } else {
    const outs = new Map<string, number>();
    const ins = new Map<string, string[]>();
    for (const e of next.edges) {
      outs.set(e.fromId, (outs.get(e.fromId) ?? 0) + 1);
      (ins.get(e.toId) ?? (ins.set(e.toId, []).get(e.toId) as string[])).push(e.fromId);
    }
    for (const n of [...next.nodes].sort((a, b) => a.y - b.y)) {
      const from = ins.get(n.id);
      if (!from || from.length !== 1) continue;
      const p = byId.get(from[0]);
      if (!p || p.y >= n.y || outs.get(p.id) !== 1 || p.x === n.x) continue;
      n.x = p.x;
      moved.add(n.id);
    }
  }
  if (!moved.size) return { ok: false, error: 'missing' };
  for (const e of next.edges) if (moved.has(e.fromId) || moved.has(e.toId)) delete e.bend;
  return { ok: true, flow: next, ids: [...moved] };
}

export function addNode(flow: Flow, type: NodeType, x: number, y: number): Result {
  if (flow.nodes.length >= EDIT_LIMITS.nodes) return { ok: false, error: 'node-limit' };
  const next = cloneFlow(flow);
  const id = newId(
    'n',
    next.nodes.map((n) => n.id),
  );
  next.nodes.push({ id, type, x: clamp(x), y: clamp(y), title: '', params: '', equip: '' });
  return { ok: true, flow: next, id };
}

export function moveNode(flow: Flow, id: string, x: number, y: number): Result {
  if (!flow.nodes.some((n) => n.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  const node = next.nodes.find((n) => n.id === id) as FlowNode;
  node.x = clamp(x);
  node.y = clamp(y);
  return { ok: true, flow: next };
}

/** Box width limits by type. The height follows the text, so only the width is stored (as `w`). */
export function widthRange(type: NodeType): { def: number; min: number; max: number } {
  if (type === 'step' || type === 'start') return { def: STEP_W, min: 140, max: 440 };
  return { def: DIAMOND_W, min: 180, max: 520 };
}
export function widthOfNode(n: FlowNode): number {
  const r = widthRange(n.type);
  return typeof n.w === 'number' && n.w >= r.min && n.w <= r.max ? n.w : r.def;
}

/** Make a box wider or narrower by about 15% per step, clamped to its type's range. */
export function resizeNode(flow: Flow, id: string, direction: 1 | -1): Result {
  const node = flow.nodes.find((n) => n.id === id);
  if (!node) return { ok: false, error: 'missing' };
  const r = widthRange(node.type);
  const w = Math.round(
    Math.min(r.max, Math.max(r.min, widthOfNode(node) * (direction > 0 ? 1.15 : 1 / 1.15))),
  );
  const next = cloneFlow(flow);
  (next.nodes.find((n) => n.id === id) as FlowNode).w = w;
  return { ok: true, flow: next };
}

/** Text size of the given boxes, about 15% per step, clamped to the allowed range. Each box steps from its own size. */
export function resizeText(flow: Flow, ids: readonly string[], direction: 1 | -1): Result {
  const want = new Set(ids);
  if (!flow.nodes.some((n) => want.has(n.id))) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  for (const n of next.nodes) {
    if (!want.has(n.id)) continue;
    n.fs =
      Math.round(
        Math.min(FS_MAX, Math.max(FS_MIN, fontOf(n) * (direction > 0 ? 1.15 : 1 / 1.15))) * 10,
      ) / 10;
  }
  return { ok: true, flow: next };
}

/** Draw an arrow. From a decision the first exit is "yes", the second is "no". */
export function connect(flow: Flow, fromId: string, toId: string): Result {
  const from = flow.nodes.find((n) => n.id === fromId),
    to = flow.nodes.find((n) => n.id === toId);
  if (!from || !to) return { ok: false, error: 'missing' };
  if (fromId === toId) return { ok: false, error: 'self' };
  if (from.type === 'product') return { ok: false, error: 'product-exit' };
  if (flow.edges.some((e) => e.fromId === fromId && e.toId === toId))
    return { ok: false, error: 'duplicate' };
  if (flow.edges.length >= EDIT_LIMITS.edges) return { ok: false, error: 'edge-limit' };
  let label: FlowEdge['label'] = '';
  if (from.type === 'decision') {
    const used = flow.edges.filter((e) => e.fromId === fromId).map((e) => e.label);
    if (!used.includes('yes')) label = 'yes';
    else if (!used.includes('no')) label = 'no';
    else return { ok: false, error: 'decision-full' };
  }
  const next = cloneFlow(flow);
  const id = newId(
    'e',
    next.edges.map((e) => e.id),
  );
  next.edges.push({ id, fromId, toId, label });
  return { ok: true, flow: next, id };
}

/** Move an arrow's adjustable run to `value` (a y or an x, see FlowEdge.bend). `null` goes back to the automatic route. */
export function setEdgeBend(flow: Flow, id: string, value: number | null): Result {
  if (!flow.edges.some((e) => e.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  const e = next.edges.find((x) => x.id === id) as FlowEdge;
  if (value === null || !Number.isFinite(value)) delete e.bend;
  else e.bend = clamp(value);
  return { ok: true, flow: next };
}

/**
 * Move one end of an arrow to another box. Moving the start follows the connect rules: not from a product, and from a
 * decision the arrow takes the free Yes/No (it keeps its own word when that is free). The dragged route is dropped.
 */
export function reconnectEdge(flow: Flow, id: string, end: 'from' | 'to', nodeId: string): Result {
  const edge = flow.edges.find((e) => e.id === id),
    node = flow.nodes.find((n) => n.id === nodeId);
  if (!edge || !node) return { ok: false, error: 'missing' };
  const fromId = end === 'from' ? nodeId : edge.fromId,
    toId = end === 'to' ? nodeId : edge.toId;
  if (fromId === edge.fromId && toId === edge.toId) return { ok: true, flow };
  if (fromId === toId) return { ok: false, error: 'self' };
  if (end === 'from' && node.type === 'product') return { ok: false, error: 'product-exit' };
  if (flow.edges.some((e) => e.id !== id && e.fromId === fromId && e.toId === toId))
    return { ok: false, error: 'duplicate' };
  let label: FlowEdge['label'] = end === 'from' ? '' : edge.label;
  if (end === 'from' && node.type === 'decision') {
    const used = flow.edges.filter((e) => e.id !== id && e.fromId === fromId).map((e) => e.label);
    if (edge.label && !used.includes(edge.label)) label = edge.label;
    else if (!used.includes('yes')) label = 'yes';
    else if (!used.includes('no')) label = 'no';
    else return { ok: false, error: 'decision-full' };
  }
  const next = cloneFlow(flow);
  const e = next.edges.find((x) => x.id === id) as FlowEdge;
  e.fromId = fromId;
  e.toId = toId;
  e.label = label;
  delete e.bend;
  return { ok: true, flow: next };
}

export function deleteNode(flow: Flow, id: string): Result {
  if (!flow.nodes.some((n) => n.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  next.nodes = next.nodes.filter((n) => n.id !== id);
  next.edges = next.edges.filter((e) => e.fromId !== id && e.toId !== id);
  return { ok: true, flow: next };
}

export function deleteEdge(flow: Flow, id: string): Result {
  if (!flow.edges.some((e) => e.id === id)) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  next.edges = next.edges.filter((e) => e.id !== id);
  return { ok: true, flow: next };
}

/** Text is cut at 500 characters. Parameters and equipment exist only on steps. */
/** Boxes and the arrows between them, taken out of a flow so they can be pasted into any flow. */
export interface Snippet {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/** Copy the given boxes (in flow order) with every arrow whose two ends are both inside the set. */
export function copyNodes(flow: Flow, ids: Iterable<string>): Snippet | null {
  const set = new Set(ids);
  const nodes = flow.nodes.filter((n) => set.has(n.id)).map((n) => ({ ...n }));
  if (!nodes.length) return null;
  const inside = new Set(nodes.map((n) => n.id));
  return {
    nodes,
    edges: flow.edges
      .filter((e) => inside.has(e.fromId) && inside.has(e.toId))
      .map((e) => ({ ...e })),
  };
}

/** Paste a copy with fresh ids, moved by (dx, dy). The new ids come back in `ids`. */
export function pasteSnippet(flow: Flow, snip: Snippet, dx: number, dy: number): Result {
  if (!snip.nodes.length) return { ok: false, error: 'missing' };
  if (flow.nodes.length + snip.nodes.length > EDIT_LIMITS.nodes)
    return { ok: false, error: 'node-limit' };
  if (flow.edges.length + snip.edges.length > EDIT_LIMITS.edges)
    return { ok: false, error: 'edge-limit' };
  const next = cloneFlow(flow);
  const used = next.nodes.map((n) => n.id);
  const map = new Map<string, string>();
  for (const n of snip.nodes) {
    const id = newId('n', used);
    used.push(id);
    map.set(n.id, id);
    const copy = { ...n, id, x: clamp(n.x + dx), y: clamp(n.y + dy) };
    delete copy.stepId; // a pasted box is a new box, not a second owner of the same step
    next.nodes.push(copy);
  }
  const usedE = next.edges.map((e) => e.id);
  for (const e of snip.edges) {
    const id = newId('e', usedE);
    usedE.push(id);
    next.edges.push({
      ...e,
      id,
      fromId: map.get(e.fromId) as string,
      toId: map.get(e.toId) as string,
    });
  }
  return { ok: true, flow: next, ids: [...map.values()] };
}

export function deleteNodes(flow: Flow, ids: Iterable<string>): Result {
  const set = new Set(ids);
  if (!flow.nodes.some((n) => set.has(n.id))) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  next.nodes = next.nodes.filter((n) => !set.has(n.id));
  next.edges = next.edges.filter((e) => !set.has(e.fromId) && !set.has(e.toId));
  return { ok: true, flow: next };
}

export function moveNodes(flow: Flow, ids: Iterable<string>, dx: number, dy: number): Result {
  const set = new Set(ids);
  if (!flow.nodes.some((n) => set.has(n.id))) return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  for (const n of next.nodes)
    if (set.has(n.id)) {
      n.x = clamp(n.x + dx);
      n.y = clamp(n.y + dy);
    }
  return { ok: true, flow: next };
}

const LAYOUT_GAP_X = 40;
const LAYOUT_GAP_Y = 70;
const LAYOUT_COMPONENT_GAP = 80;
/** Side text (parameters left, equipment right) is drawn outside the box, so it needs room too. */
const SIDE_ROOM = 202;
const defaultHeight = (type: NodeType): number => (type === 'decision' ? 110 : 60);

/**
 * Auto-layout: arrange boxes top to bottom by flow. With `ids`, only those boxes move; the others stay.
 * The top-left corner of what is arranged stays where it was. Arrows leaving a decision are ordered Yes then No,
 * so Yes sits under the decision and No to its right. Loops back (cycles) do not push boxes upward.
 * `heightOf` can give the drawn height of a box; without it a default by type is used.
 */
export function autoLayout(
  flow: Flow,
  ids?: Iterable<string>,
  heightOf?: (id: string) => number,
): Result {
  const all = flow.nodes;
  const wanted = ids ? new Set(ids) : null;
  const subset = all.filter((n) => !wanted || wanted.has(n.id));
  if (subset.length < 2) return { ok: false, error: 'missing' };
  const inSet = new Set(subset.map((n) => n.id));
  const byId = new Map(subset.map((n) => [n.id, n] as const));
  const edges = flow.edges.filter((e) => inSet.has(e.fromId) && inSet.has(e.toId));
  const out = new Map<string, FlowEdge[]>();
  const inc = new Map<string, FlowEdge[]>();
  for (const n of subset) {
    out.set(n.id, []);
    inc.set(n.id, []);
  }
  const rank = (l: FlowEdge['label']) => (l === 'yes' ? 0 : l === 'no' ? 1 : 2);
  for (const e of edges) {
    (out.get(e.fromId) as FlowEdge[]).push(e);
    (inc.get(e.toId) as FlowEdge[]).push(e);
  }
  for (const list of out.values()) list.sort((a, b) => rank(a.label) - rank(b.label));
  const reading = (a: FlowNode, b: FlowNode) => a.y - b.y || a.x - b.x;

  // Cycle breaking: a depth-first walk marks edges that point back to a box still being visited.
  const back = new Set<string>();
  const state = new Map<string, 1 | 2>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const e of out.get(id) as FlowEdge[]) {
      const s = state.get(e.toId);
      if (s === 1) back.add(e.id);
      else if (!s) visit(e.toId);
    }
    state.set(id, 2);
  };
  const starts = [...subset].sort(
    (a, b) =>
      ((inc.get(a.id) as FlowEdge[]).length ? 1 : 0) -
        ((inc.get(b.id) as FlowEdge[]).length ? 1 : 0) || reading(a, b),
  );
  for (const n of starts) if (!state.has(n.id)) visit(n.id);
  const fwdIn = (id: string) => (inc.get(id) as FlowEdge[]).filter((e) => !back.has(e.id));

  // Layer = longest path from a start box.
  const layer = new Map<string, number>();
  const layerOf = (id: string): number => {
    const known = layer.get(id);
    if (known !== undefined) return known;
    const v = fwdIn(id).reduce((m, e) => Math.max(m, layerOf(e.fromId) + 1), 0);
    layer.set(id, v);
    return v;
  };
  for (const n of subset) layerOf(n.id);

  // Connected groups of boxes are arranged separately and placed side by side, in their old left-to-right order.
  const comp = new Map<string, number>();
  const groups: FlowNode[][] = [];
  for (const n of [...subset].sort((a, b) => a.x - b.x || a.y - b.y)) {
    if (comp.has(n.id)) continue;
    const g: FlowNode[] = [];
    const stack = [n.id];
    comp.set(n.id, groups.length);
    while (stack.length) {
      const id = stack.pop() as string;
      g.push(byId.get(id) as FlowNode);
      for (const e of [...(out.get(id) as FlowEdge[]), ...(inc.get(id) as FlowEdge[])]) {
        const other = e.fromId === id ? e.toId : e.fromId;
        if (!comp.has(other)) {
          comp.set(other, groups.length);
          stack.push(other);
        }
      }
    }
    groups.push(g);
  }

  const height = (n: FlowNode) => Math.max(20, heightOf?.(n.id) ?? defaultHeight(n.type));
  const left = (n: FlowNode) =>
    widthOfNode(n) / 2 + (n.type === 'step' && n.params ? SIDE_ROOM : 0);
  const right = (n: FlowNode) =>
    widthOfNode(n) / 2 + (n.type === 'step' && n.equip ? SIDE_ROOM : 0);

  const pos = new Map<string, { x: number; y: number }>();
  let cursor = 0;
  for (const g of groups) {
    const rows = new Map<number, FlowNode[]>();
    for (const n of g) {
      const k = layer.get(n.id) as number;
      (rows.get(k) ?? (rows.set(k, []).get(k) as FlowNode[])).push(n);
    }
    const xs = new Map<string, number>();
    let y = 0;
    let minL = Infinity;
    let maxR = -Infinity;
    for (const k of [...rows.keys()].sort((a, b) => a - b)) {
      const row = rows.get(k) as FlowNode[];
      const want = new Map<string, number>();
      for (const n of row) {
        const parents = fwdIn(n.id)
          .map((e) => xs.get(e.fromId))
          .filter((v): v is number => v !== undefined);
        want.set(n.id, parents.length ? parents.reduce((a, b) => a + b, 0) / parents.length : n.x);
      }
      const edgeRank = (n: FlowNode) => Math.min(3, ...fwdIn(n.id).map((e) => rank(e.label)));
      row.sort(
        (a, b) =>
          (want.get(a.id) as number) - (want.get(b.id) as number) ||
          edgeRank(a) - edgeRank(b) ||
          a.x - b.x,
      );
      let prev: FlowNode | null = null;
      for (const n of row) {
        let x = want.get(n.id) as number;
        if (prev)
          x = Math.max(x, (xs.get(prev.id) as number) + right(prev) + LAYOUT_GAP_X + left(n));
        xs.set(n.id, x);
        prev = n;
      }
      const bandH = Math.max(...row.map(height));
      for (const n of row) {
        pos.set(n.id, { x: xs.get(n.id) as number, y: y + bandH / 2 });
        minL = Math.min(minL, (xs.get(n.id) as number) - left(n));
        maxR = Math.max(maxR, (xs.get(n.id) as number) + right(n));
      }
      y += bandH + LAYOUT_GAP_Y;
    }
    for (const n of g) {
      const p = pos.get(n.id) as { x: number; y: number };
      p.x += cursor - minL;
    }
    cursor += maxR - minL + LAYOUT_COMPONENT_GAP;
  }

  // Keep the top-left corner of the arranged boxes where it was.
  const topLeft = (get: (n: FlowNode) => { x: number; y: number }) => ({
    x: Math.min(...subset.map((n) => get(n).x - left(n))),
    y: Math.min(...subset.map((n) => get(n).y - height(n) / 2)),
  });
  const before = topLeft((n) => n);
  const after = topLeft((n) => pos.get(n.id) as { x: number; y: number });
  const next = cloneFlow(flow);
  for (const n of next.nodes) {
    const p = pos.get(n.id);
    if (!p) continue;
    n.x = clamp(Math.round(p.x - after.x + before.x));
    n.y = clamp(Math.round(p.y - after.y + before.y));
  }
  for (const e of next.edges) if (inSet.has(e.fromId) && inSet.has(e.toId)) delete e.bend; // dragged routes no longer fit
  return { ok: true, flow: next, ids: subset.map((n) => n.id) };
}

export function setText(flow: Flow, id: string, field: TextField, value: string): Result {
  const node = flow.nodes.find((n) => n.id === id);
  if (!node) return { ok: false, error: 'missing' };
  if (field !== 'title' && node.type !== 'step') return { ok: false, error: 'missing' };
  const next = cloneFlow(flow);
  (next.nodes.find((n) => n.id === id) as FlowNode)[field] = String(value).slice(
    0,
    EDIT_LIMITS.text,
  );
  return { ok: true, flow: next };
}

/** Swap yes and no on a decision exit. If the other exit exists, both swap so labels never repeat. */
export function swapLabel(flow: Flow, edgeId: string): Result {
  const edge = flow.edges.find((e) => e.id === edgeId);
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
  discardLast(): void {
    this.past.pop();
  }
  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  get size(): number {
    return this.past.length;
  }
}

/** Build a chain of step boxes from process steps, laid out top to bottom. Each box keeps the step id. Titles are cut to the model limits. */
export function flowFromSteps(steps: (string | { id?: string; title: string })[]): Flow {
  let flow = emptyFlow();
  steps.slice(0, EDIT_LIMITS.nodes).forEach((st, i) => {
    const added = addNode(flow, 'step', 0, i * 120);
    if (!added.ok) return;
    flow = added.flow;
    const node = flow.nodes[flow.nodes.length - 1];
    node.title = String(typeof st === 'string' ? st : st.title || '').slice(0, EDIT_LIMITS.text);
    if (typeof st !== 'string' && st.id) node.stepId = st.id;
  });
  for (let i = 1; i < flow.nodes.length; i++) {
    const c = connect(flow, flow.nodes[i - 1].id, flow.nodes[i].id);
    if (c.ok) flow = c.flow;
  }
  const laid = autoLayout(flow);
  return laid.ok ? laid.flow : flow;
}

/** Step boxes of a flow in reading order (top to bottom, then left to right). Decisions and products are skipped. */
export function stepsFromFlow(
  flow: Flow,
): { nodeId: string; stepId?: string; title: string; params: string }[] {
  return flow.nodes
    .filter((n) => n.type === 'step')
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((n) => ({ nodeId: n.id, stepId: n.stepId, title: n.title, params: n.params }));
}

/**
 * Keep boxes and process steps in line. A linked box takes the step title; a box whose step is gone is unlinked.
 * With `fromBoxes`, the step title follows the box instead (used right after the user edits the flow).
 * Returns the flow, the number of changed boxes and the (possibly renamed) step titles.
 */
export function syncSteps(
  flow: Flow,
  steps: { id: string; title: string }[],
  fromBoxes = false,
): { flow: Flow; changed: number; renames: { id: string; title: string }[] } {
  const byId = new Map(steps.map((s) => [s.id, s] as const));
  const next = cloneFlow(flow);
  const renames: { id: string; title: string }[] = [];
  let changed = 0;
  for (const n of next.nodes) {
    if (n.stepId === undefined) continue;
    const st = byId.get(n.stepId);
    if (!st || n.type !== 'step') {
      delete n.stepId;
      changed++;
      continue;
    }
    if (n.title === st.title) continue;
    if (fromBoxes) renames.push({ id: st.id, title: n.title });
    else {
      n.title = st.title;
      changed++;
    }
  }
  return { flow: next, changed, renames };
}
