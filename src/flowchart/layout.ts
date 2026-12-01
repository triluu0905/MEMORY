// Pure flowchart layout. No DOM here, so the server test build can import it.
// Node x,y are the CENTER of the node.

/** start = oval (input material), step = rectangle, product = diamond (result), separation = triangle (settling/filtering). 'decision' is a legacy diamond with Yes/No exits; it can no longer be added. */
export type NodeType = 'step' | 'decision' | 'product' | 'start' | 'separation';
export interface FlowNode { id: string; type: NodeType; x: number; y: number; title: string; params: string; equip: string; w?: number; /** Id of the process step this box stands for. Only on step boxes. */ stepId?: string }
/** `bend` is the dragged position of the arrow's movable run: a y for a horizontal run, an x for a vertical one. */
export interface FlowEdge { id: string; fromId: string; toId: string; label: '' | 'yes' | 'no'; bend?: number }
export interface Flow { v: 1; nodes: FlowNode[]; edges: FlowEdge[] }

export interface Labels { yes: string; no: string; step: string; decision: string; product: string; start: string; separation: string; to: string; empty: string }
export type Measure = (text: string) => number;

export interface TextLine { text: string; x: number; y: number }
export interface SideText { lines: TextLine[]; anchor: 'start' | 'end' }
export interface SceneNode {
  id: string; type: NodeType; cx: number; cy: number; w: number; h: number;
  lines: TextLine[]; params: SideText | null; equip: SideText | null; aria: string;
  /** Triangle: arrows leave its sides at half height, where the slanted edge is. */
  tri?: boolean;
  /** Process step this box belongs to, when it is a step box. */
  stepId?: string;
}
export type Pt = readonly [number, number];
/** `pts` is the arrow path: horizontal and vertical segments only. x1..y2 are its first and last point. */
export interface SceneEdge {
  id: string; pts: Pt[]; x1: number; y1: number; x2: number; y2: number; label: string; lx: number; ly: number; aria: string;
  /** Which coordinate the movable run changes ('y': a horizontal run moves up/down), and where its handle sits. Null when the route is automatic. */
  bendAxis: 'x' | 'y' | null; bendAt: Pt | null;
}
export interface Bounds { x: number; y: number; w: number; h: number }
export interface Scene { nodes: SceneNode[]; edges: SceneEdge[]; bounds: Bounds }

export const LINE = 18;
const PAD = 12;
export const STEP_W = 220;
export const DIAMOND_W = 260;
export const SEPARATION_W = 240;
/** A stored width is trusted only inside this range; anything else falls back to the default. */
function widthOf(n: FlowNode, fallback: number): number {
  return finite(n.w) && n.w >= 100 && n.w <= 600 ? n.w : fallback;
}
const SIDE_W = 190;
const SIDE_GAP = 12;
const MARGIN = 24;

const TYPES: NodeType[] = ['step', 'decision', 'product', 'start', 'separation'];

function finite(n: unknown): n is number { return typeof n === 'number' && Number.isFinite(n) }

/** True when the stored value can be drawn. Anything else is treated as damaged data. */
export function flowReadable(flow: unknown): flow is Flow {
  if (!flow || typeof flow !== 'object') return false;
  const f = flow as Record<string, unknown>;
  if (f.v !== 1 || !Array.isArray(f.nodes) || !Array.isArray(f.edges)) return false;
  return f.nodes.every(n => !!n && typeof n === 'object'
    && TYPES.includes((n as FlowNode).type) && finite((n as FlowNode).x) && finite((n as FlowNode).y)
    && typeof (n as FlowNode).id === 'string' && typeof (n as FlowNode).title === 'string')
    && f.edges.every(e => !!e && typeof e === 'object' && typeof (e as FlowEdge).fromId === 'string' && typeof (e as FlowEdge).toId === 'string');
}

export function flowIsEmpty(flow: unknown): boolean {
  return !flow || !Array.isArray((flow as Flow).nodes) || (flow as Flow).nodes.length === 0;
}

/** Wrap text to a width. Keeps explicit line breaks; splits words longer than the width. */
export function wrapText(text: string, maxWidth: number, measure: Measure): string[] {
  const out: string[] = [];
  for (const paragraph of String(text ?? '').split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? line + ' ' + word : word;
      if (measure(candidate) <= maxWidth) { line = candidate; continue; }
      if (line) { out.push(line); line = ''; }
      let rest = word;
      while (measure(rest) > maxWidth && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut--;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    out.push(line);
  }
  return out.length ? out : [''];
}

function block(lines: string[], x: number, cy: number): TextLine[] {
  const top = cy - ((lines.length - 1) * LINE) / 2;
  return lines.map((text, i) => ({ text, x, y: top + i * LINE }));
}

function sideText(text: string, x: number, cy: number, anchor: 'start' | 'end', measure: Measure): SideText | null {
  if (!text || !text.trim()) return null;
  return { lines: block(wrapText(text, SIDE_W, measure), x, cy), anchor };
}

function sideWidth(side: SideText | null, measure: Measure): number {
  return side ? Math.max(...side.lines.map(l => measure(l.text))) : 0;
}

const LANE = 32;
const SIDE_LABEL = 22;

/** Drop repeated points and points in the middle of a straight run. */
function tidy(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) out.splice(i, 1);
  }
  return out;
}

export type Box = { cx: number; cy: number; w: number; h: number; tri?: boolean };
/** Half the width where side arrows attach. A triangle is half as wide at mid height. */
const halfW = (b: Box) => (b.tri ? b.w / 4 : b.w / 2);
export interface Route { pts: Pt[]; axis: 'x' | 'y' | null; at: Pt | null }

const CLEAR = 12;
const bounds = (b: Box, grow: number) => ({ l: b.cx - b.w / 2 - grow, r: b.cx + b.w / 2 + grow, t: b.cy - b.h / 2 - grow, b: b.cy + b.h / 2 + grow });

/** True when a straight run goes through the inside of any box (touching the edge is fine). */
function crosses(pts: readonly Pt[], obstacles: readonly Box[]): boolean {
  const rects = obstacles.map(o => bounds(o, 4));
  for (let i = 1; i < pts.length; i++) {
    const x0 = Math.min(pts[i - 1][0], pts[i][0]), x1 = Math.max(pts[i - 1][0], pts[i][0]);
    const y0 = Math.min(pts[i - 1][1], pts[i][1]), y1 = Math.max(pts[i - 1][1], pts[i][1]);
    for (const r of rects) if (x1 > r.l && x0 < r.r && y1 > r.t && y0 < r.b) return true;
  }
  return false;
}

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const dirOf = (p: Pt, q: Pt) => (q[0] > p[0] ? 0 : q[1] > p[1] ? 1 : q[0] < p[0] ? 2 : 3);

/**
 * Find a route around the boxes on a grid made of the box edges (plus a margin) and the two ports.
 * Cheapest path by length plus a penalty for every turn. Returns null when there is none or the grid is too big.
 */
function detour(start: Pt, startDir: number, end: Pt, endDir: number, a: Box, b: Box, others: readonly Box[]): Pt[] | null {
  const s1: Pt = [start[0] + DX[startDir] * CLEAR, start[1] + DY[startDir] * CLEAR];
  const e1: Pt = [end[0] - DX[endDir] * CLEAR, end[1] - DY[endDir] * CLEAR];
  const rects = [bounds(a, 1), bounds(b, 1), ...others.map(o => bounds(o, CLEAR))];
  const xset = new Set<number>([start[0], end[0], s1[0], e1[0], a.cx, b.cx]);
  const yset = new Set<number>([start[1], end[1], s1[1], e1[1], a.cy, b.cy]);
  for (const r of rects) { xset.add(r.l); xset.add(r.r); yset.add(r.t); yset.add(r.b); }
  const xs = [...xset].sort((p, q) => p - q), ys = [...yset].sort((p, q) => p - q);
  const X = xs.length, Y = ys.length;
  if (X * Y > 60000) return null;
  const ix = new Map(xs.map((v, i) => [v, i] as const)), iy = new Map(ys.map((v, i) => [v, i] as const));
  // blockedH[j*X+i]: the run from column i to i+1 on row j is inside a box. blockedV[j*X+i]: row j to j+1 on column i.
  const blockedH = new Uint8Array(X * Y), blockedV = new Uint8Array(X * Y);
  for (const r of rects) {
    const i0 = ix.get(r.l) as number, i1 = ix.get(r.r) as number, j0 = iy.get(r.t) as number, j1 = iy.get(r.b) as number;
    for (let j = j0 + 1; j < j1; j++) for (let i = i0; i < i1; i++) blockedH[j * X + i] = 1;
    for (let i = i0 + 1; i < i1; i++) for (let j = j0; j < j1; j++) blockedV[j * X + i] = 1;
  }
  const TURN = 30;
  const n = X * Y * 4;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [];
  const push = (d: number, k: number) => {
    heap.push([d, k]);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop() as [number, number];
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  const si = ix.get(s1[0]), sj = iy.get(s1[1]), ei = ix.get(e1[0]), ej = iy.get(e1[1]);
  if (si === undefined || sj === undefined || ei === undefined || ej === undefined) return null;
  const k0 = (sj * X + si) * 4 + startDir;
  dist[k0] = 0;
  push(0, k0);
  let goal = -1;
  while (heap.length) {
    const [d, k] = pop();
    if (d > dist[k]) continue;
    const dir = k & 3, cell = k >> 2, i = cell % X, j = (cell - i) / X;
    if (i === ei && j === ej) { goal = k; break; }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === ((dir + 2) & 3)) continue;
      const ni = i + DX[nd], nj = j + DY[nd];
      if (ni < 0 || nj < 0 || ni >= X || nj >= Y) continue;
      const hit = nd === 0 ? blockedH[j * X + i] : nd === 2 ? blockedH[j * X + ni] : nd === 1 ? blockedV[j * X + i] : blockedV[nj * X + i];
      if (hit) continue;
      const step = Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]);
      const nk = (nj * X + ni) * 4 + nd, cost = d + step + (nd === dir ? 0 : TURN);
      if (cost < dist[nk]) { dist[nk] = cost; prev[nk] = k; push(cost, nk); }
    }
  }
  if (goal < 0) return null;
  const path: Pt[] = [];
  for (let k = goal; k >= 0; k = prev[k]) { const cell = k >> 2, i = cell % X, j = (cell - i) / X; path.push([xs[i], ys[j]]); }
  path.reverse();
  return tidy([start, ...path, end]);
}

/**
 * Route one arrow with horizontal and vertical segments, from a port on the middle of a box side.
 * Target below: leave the bottom, enter the top (a decision's "no" leaves by the side). Target above (a loop back):
 * go out on the right side and come back in on the right side (a decision's "yes": the left side). Same row: leave one side, enter the facing side.
 * `bend` moves the one adjustable run (set by dragging). Without it, and when the plain route would pass through
 * another box in `obstacles`, a detour around the boxes is searched instead.
 */
export function routeEdgeFull(a: Box, b: Box, label: '' | 'yes' | 'no', isDecision: boolean, obstacles: readonly Box[] = [], bend?: number): Route | null {
  const aTop = a.cy - a.h / 2, aBot = a.cy + a.h / 2, aL = a.cx - halfW(a), aR = a.cx + halfW(a);
  const bTop = b.cy - b.h / 2, bBot = b.cy + b.h / 2, bL = b.cx - halfW(b), bR = b.cx + halfW(b);
  if (Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2) return null; // boxes overlap
  const my = (a.cy + b.cy) / 2, mx = (a.cx + b.cx) / 2;
  let route: Route;
  if (bTop > aBot) {
    if (isDecision && label === 'no' && Math.abs(b.cx - a.cx) > a.w / 2 + 10) {
      const side = b.cx >= a.cx ? aR : aL;
      route = { pts: tidy([[side, a.cy], [b.cx, a.cy], [b.cx, bTop]]), axis: null, at: null };
    } else {
      const mid = bend ?? Math.round((aBot + bTop) / 2);
      route = { pts: tidy([[a.cx, aBot], [a.cx, mid], [b.cx, mid], [b.cx, bTop]]), axis: a.cx === b.cx ? null : 'y', at: a.cx === b.cx ? null : [mx, mid] };
    }
  } else if (bBot < aTop) {
    // A decision's "yes" loops round the left so it does not share a port (and a label spot) with "no".
    if (isDecision && label === 'yes') {
      const x = bend ?? Math.min(aL, bL) - LANE;
      route = { pts: tidy([[aL, a.cy], [x, a.cy], [x, b.cy], [bL, b.cy]]), axis: 'x', at: [x, my] };
    } else {
      const x = bend ?? Math.max(aR, bR) + LANE;
      route = { pts: tidy([[aR, a.cy], [x, a.cy], [x, b.cy], [bR, b.cy]]), axis: 'x', at: [x, my] };
    }
  } else if (b.cx > a.cx) {
    const mid = bend ?? Math.round((aR + bL) / 2);
    route = { pts: tidy([[aR, a.cy], [mid, a.cy], [mid, b.cy], [bL, b.cy]]), axis: a.cy === b.cy ? null : 'x', at: a.cy === b.cy ? null : [mid, my] };
  } else {
    const mid = bend ?? Math.round((aL + bR) / 2);
    route = { pts: tidy([[aL, a.cy], [mid, a.cy], [mid, b.cy], [bR, b.cy]]), axis: a.cy === b.cy ? null : 'x', at: a.cy === b.cy ? null : [mid, my] };
  }
  if (bend === undefined && obstacles.length && crosses(route.pts, obstacles)) {
    const p = route.pts;
    const around = detour(p[0], dirOf(p[0], p[1]), p[p.length - 1], dirOf(p[p.length - 2], p[p.length - 1]), a, b, obstacles);
    if (around && !crosses(around, obstacles)) return { pts: around, axis: null, at: null };
  }
  return route;
}

/** Same as `routeEdgeFull`, points only. */
export function routeEdge(a: Box, b: Box, label: '' | 'yes' | 'no', isDecision: boolean, obstacles: readonly Box[] = [], bend?: number): Pt[] | null {
  return routeEdgeFull(a, b, label, isDecision, obstacles, bend)?.pts ?? null;
}

/** SVG path for an arrow: straight runs with small rounded corners. */
export function edgePath(pts: readonly Pt[], radius = 10): string {
  if (!pts.length) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    const next = pts[i + 1];
    if (!next) { d += `L${x} ${y}`; continue; }
    const prev = pts[i - 1];
    const r = Math.min(radius, Math.hypot(x - prev[0], y - prev[1]) / 2, Math.hypot(next[0] - x, next[1] - y) / 2);
    const ux = Math.sign(x - prev[0]), uy = Math.sign(y - prev[1]), vx = Math.sign(next[0] - x), vy = Math.sign(next[1] - y);
    d += `L${x - ux * r} ${y - uy * r}Q${x} ${y} ${x + vx * r} ${y + vy * r}`;
  }
  return d;
}

/** Where the Yes / No word sits: beside the first run of the arrow, clear of the box. */
function labelSpot(pts: readonly Pt[]): { x: number; y: number } {
  const [p, q] = [pts[0], pts[1] ?? pts[0]];
  if (p[0] === q[0]) return { x: p[0] + SIDE_LABEL, y: p[1] + Math.min(Math.abs(q[1] - p[1]) / 2, 14) * Math.sign(q[1] - p[1] || 1) };
  return { x: p[0] + Math.min(Math.abs(q[0] - p[0]) / 2, 26) * Math.sign(q[0] - p[0]), y: p[1] - 12 };
}

export function buildScene(input: unknown, labels: Labels, measure: Measure): Scene {
  const empty: Scene = { nodes: [], edges: [], bounds: { x: 0, y: 0, w: 0, h: 0 } };
  if (!flowReadable(input)) return empty;
  const flow = input;
  const names: Record<NodeType, string> = { step: labels.step, decision: labels.decision, product: labels.product, start: labels.start, separation: labels.separation };

  const nodes: SceneNode[] = flow.nodes.map(n => {
    const title = typeof n.title === 'string' ? n.title : '';
    let w: number, h: number, lines: string[];
    if (n.type === 'step') {
      w = widthOf(n, STEP_W);
      lines = wrapText(title, w - 2 * PAD, measure);
      h = Math.max(48, lines.length * LINE + 2 * PAD);
    } else if (n.type === 'start') {
      w = widthOf(n, STEP_W);
      lines = wrapText(title, w * 0.7 - 2 * PAD, measure);
      h = Math.max(56, lines.length * LINE + 2 * PAD + 12);
    } else {
      w = widthOf(n, n.type === 'separation' ? SEPARATION_W : DIAMOND_W);
      lines = wrapText(title, w / 2 - 8, measure);
      h = Math.max(100, lines.length * LINE * 2 + 16);
    }
    const isStep = n.type === 'step';
    return {
      id: n.id, type: n.type, cx: n.x, cy: n.y, w, h,
      lines: block(lines, n.x, n.type === 'separation' ? n.y + h / 6 : n.y),
      params: isStep ? sideText(n.params as string, n.x - w / 2 - SIDE_GAP, n.y, 'end', measure) : null,
      equip: isStep ? sideText(n.equip as string, n.x + w / 2 + SIDE_GAP, n.y, 'start', measure) : null,
      aria: '',
      ...(n.type === 'separation' ? { tri: true } : {}),
      ...(isStep && n.stepId ? { stepId: n.stepId } : {})
    };
  });
  const byId = new Map(nodes.map(n => [n.id, n]));

  const edges: SceneEdge[] = [];
  const targets = new Map<string, string[]>();
  flow.edges.forEach(e => {
    const a = byId.get(e.fromId), b = byId.get(e.toId);
    if (!a || !b) return;
    const found = routeEdgeFull(a, b, e.label, a.type === 'decision', nodes.filter(m => m !== a && m !== b), finite(e.bend) ? e.bend : undefined);
    if (!found || found.pts.length < 2) return;
    const pts = found.pts;
    const label = e.label === 'yes' ? labels.yes : e.label === 'no' ? labels.no : '';
    const ia = flow.nodes.findIndex(n => n.id === e.fromId), ib = flow.nodes.findIndex(n => n.id === e.toId);
    const spot = labelSpot(pts);
    edges.push({
      id: e.id, pts, x1: pts[0][0], y1: pts[0][1], x2: pts[pts.length - 1][0], y2: pts[pts.length - 1][1], label,
      aria: `${names[a.type]} ${ia + 1} ${labels.to} ${names[b.type]} ${ib + 1}` + (label ? ` (${label})` : ''),
      lx: spot.x, ly: spot.y, bendAxis: found.axis, bendAt: found.at
    });
    const list = targets.get(a.id) ?? [];
    list.push(b.id);
    targets.set(a.id, list);
  });

  nodes.forEach((n, i) => {
    const src = flow.nodes[i];
    const to = (targets.get(n.id) ?? []).map(id => {
      const k = nodes.findIndex(m => m.id === id);
      return `${names[nodes[k].type]} ${k + 1}`;
    });
    n.aria = `${names[n.type]} ${i + 1}: ${(src.title || labels.empty).replace(/\s+/g, ' ')}` + (to.length ? `, ${labels.to} ${to.join('; ')}` : '');
  });

  if (!nodes.length) return empty;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1);
  };
  nodes.forEach(n => {
    grow(n.cx - n.w / 2, n.cy - n.h / 2, n.cx + n.w / 2, n.cy + n.h / 2);
    for (const side of [n.params, n.equip]) {
      if (!side) continue;
      const width = sideWidth(side, measure), x = side.lines[0].x;
      const top = side.lines[0].y - LINE / 2, bottom = side.lines[side.lines.length - 1].y + LINE / 2;
      if (side.anchor === 'end') grow(x - width, top, x, bottom); else grow(x, top, x + width, bottom);
    }
  });
  edges.forEach(e => {
    for (const [x, y] of e.pts) grow(x, y, x, y);
    if (e.label) grow(e.lx - 20, e.ly - 10, e.lx + 20, e.ly + 10);
  });
  return {
    nodes, edges,
    bounds: { x: minX - MARGIN, y: minY - MARGIN, w: maxX - minX + 2 * MARGIN, h: maxY - minY + 2 * MARGIN }
  };
}
