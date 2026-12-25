// Pure flowchart layout. No DOM here, so the server test build can import it.
// Node x,y are the CENTER of the node.

/** start = oval (input material), step = square-cornered rectangle, product = oval (result). 'decision' is a legacy node drawn as an oval with Yes/No exits; it can no longer be added. */
import { labelSpot, routeEdgeFull, type Pt } from './route.js';

export { edgePath, routeEdge, routeEdgeFull } from './route.js';
export type { Box, Pt, Route } from './route.js';

export type NodeType = 'step' | 'decision' | 'product' | 'start';
export interface FlowNode {
  id: string;
  type: NodeType;
  x: number;
  y: number;
  title: string;
  params: string;
  equip: string;
  w?: number;
  /** Text size in px (8 to 32). Missing means the default, 11.2. */ fs?: number;
  /** Id of the process step this box stands for. Only on step boxes. */ stepId?: string;
}
/** `bend` is the dragged position of the arrow's movable run: a y for a horizontal run, an x for a vertical one. */
export interface FlowEdge {
  id: string;
  fromId: string;
  toId: string;
  label: '' | 'yes' | 'no';
  bend?: number;
}
export interface Flow {
  v: 1;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface Labels {
  yes: string;
  no: string;
  step: string;
  decision: string;
  product: string;
  start: string;
  to: string;
  empty: string;
}
export type Measure = (text: string) => number;

export interface TextLine {
  text: string;
  x: number;
  y: number;
}
export interface SideText {
  lines: TextLine[];
  anchor: 'start' | 'end';
  /** Widest line, in px at the box's own text size. */ width: number;
  lh: number;
}
export interface SceneNode {
  id: string;
  type: NodeType;
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Text size and line height of this box and its side texts. */ fs: number;
  lh: number;
  lines: TextLine[];
  params: SideText | null;
  equip: SideText | null;
  aria: string;
  /** Process step this box belongs to, when it is a step box. */
  stepId?: string;
}
/** `pts` is the arrow path: horizontal and vertical segments only. x1..y2 are its first and last point. */
export interface SceneEdge {
  id: string;
  pts: Pt[];
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  lx: number;
  ly: number;
  aria: string;
  /** Which coordinate the movable run changes ('y': a horizontal run moves up/down), and where its handle sits. Null when the route is automatic. */
  bendAxis: 'x' | 'y' | null;
  bendAt: Pt | null;
}
export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Scene {
  nodes: SceneNode[];
  edges: SceneEdge[];
  bounds: Bounds;
}

export const LINE = 14.4;
export const BASE_FS = 11.2;
export const FS_MIN = 8;
export const FS_MAX = 32;
/** A stored text size is trusted only inside its range; anything else falls back to the default. */
export function fontOf(n: { fs?: unknown }): number {
  return typeof n.fs === 'number' && Number.isFinite(n.fs) && n.fs >= FS_MIN && n.fs <= FS_MAX
    ? n.fs
    : BASE_FS;
}
const PAD = 12;
export const STEP_W = 220;
export const DIAMOND_W = 260;
/** A stored width is trusted only inside this range; anything else falls back to the default. */
function widthOf(n: FlowNode, fallback: number): number {
  return finite(n.w) && n.w >= 100 && n.w <= 600 ? n.w : fallback;
}
const SIDE_W = 190;
const SIDE_GAP = 12;
const MARGIN = 24;

const TYPES: NodeType[] = ['step', 'decision', 'product', 'start'];

function finite(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/** True when the stored value can be drawn. Anything else is treated as damaged data. */
export function flowReadable(flow: unknown): flow is Flow {
  if (!flow || typeof flow !== 'object') return false;
  const f = flow as Record<string, unknown>;
  if (f.v !== 1 || !Array.isArray(f.nodes) || !Array.isArray(f.edges)) return false;
  return (
    f.nodes.every(
      (n) =>
        !!n &&
        typeof n === 'object' &&
        TYPES.includes((n as FlowNode).type) &&
        finite((n as FlowNode).x) &&
        finite((n as FlowNode).y) &&
        typeof (n as FlowNode).id === 'string' &&
        typeof (n as FlowNode).title === 'string',
    ) &&
    f.edges.every(
      (e) =>
        !!e &&
        typeof e === 'object' &&
        typeof (e as FlowEdge).fromId === 'string' &&
        typeof (e as FlowEdge).toId === 'string',
    )
  );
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
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) {
        out.push(line);
        line = '';
      }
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

function block(lines: string[], x: number, cy: number, lh: number = LINE): TextLine[] {
  const top = cy - ((lines.length - 1) * lh) / 2;
  return lines.map((text, i) => ({ text, x, y: top + i * lh }));
}

/** `measure` is already scaled to the box's text size, `scale` sets the line height. */
function sideText(
  text: string,
  x: number,
  cy: number,
  anchor: 'start' | 'end',
  measure: Measure,
  scale: number,
): SideText | null {
  if (!text || !text.trim()) return null;
  const wrapped = wrapText(text, SIDE_W, measure),
    lh = LINE * scale;
  return {
    lines: block(wrapped, x, cy, lh),
    anchor,
    width: Math.max(...wrapped.map((l) => measure(l))),
    lh,
  };
}

export function buildScene(input: unknown, labels: Labels, measureBase: Measure): Scene {
  const empty: Scene = { nodes: [], edges: [], bounds: { x: 0, y: 0, w: 0, h: 0 } };
  if (!flowReadable(input)) return empty;
  const flow = input;
  const names: Record<NodeType, string> = {
    step: labels.step,
    decision: labels.decision,
    product: labels.product,
    start: labels.start,
  };

  const nodes: SceneNode[] = flow.nodes.map((n) => {
    const title = typeof n.title === 'string' ? n.title : '';
    const fs = fontOf(n),
      k = fs / BASE_FS,
      lh = LINE * k;
    const measure = (t: string) => measureBase(t) * k;
    let w: number, h: number, lines: string[];
    if (n.type === 'step') {
      w = widthOf(n, STEP_W);
      lines = wrapText(title, w - 2 * PAD, measure);
      h = Math.max(48, lines.length * lh + 2 * PAD);
    } else if (n.type === 'start') {
      w = widthOf(n, STEP_W);
      lines = wrapText(title, w * 0.7 - 2 * PAD, measure);
      h = Math.max(56, lines.length * lh + 2 * PAD + 12);
    } else {
      w = widthOf(n, DIAMOND_W);
      lines = wrapText(title, w / 2 - 8, measure);
      h = Math.max(100, lines.length * lh * 2 + 16);
    }
    const isStep = n.type === 'step';
    return {
      id: n.id,
      type: n.type,
      cx: n.x,
      cy: n.y,
      w,
      h,
      fs,
      lh,
      lines: block(lines, n.x, n.y, lh),
      params: isStep
        ? sideText(n.params as string, n.x - w / 2 - SIDE_GAP, n.y, 'end', measure, k)
        : null,
      equip: isStep
        ? sideText(n.equip as string, n.x + w / 2 + SIDE_GAP, n.y, 'start', measure, k)
        : null,
      aria: '',
      ...(isStep && n.stepId ? { stepId: n.stepId } : {}),
    };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const edges: SceneEdge[] = [];
  const targets = new Map<string, string[]>();
  flow.edges.forEach((e) => {
    const a = byId.get(e.fromId),
      b = byId.get(e.toId);
    if (!a || !b) return;
    const found = routeEdgeFull(
      a,
      b,
      e.label,
      a.type === 'decision',
      nodes.filter((m) => m !== a && m !== b),
      finite(e.bend) ? e.bend : undefined,
    );
    if (!found || found.pts.length < 2) return;
    const pts = found.pts;
    const label = e.label === 'yes' ? labels.yes : e.label === 'no' ? labels.no : '';
    const ia = flow.nodes.findIndex((n) => n.id === e.fromId),
      ib = flow.nodes.findIndex((n) => n.id === e.toId);
    const spot = labelSpot(pts);
    edges.push({
      id: e.id,
      pts,
      x1: pts[0][0],
      y1: pts[0][1],
      x2: pts[pts.length - 1][0],
      y2: pts[pts.length - 1][1],
      label,
      aria:
        `${names[a.type]} ${ia + 1} ${labels.to} ${names[b.type]} ${ib + 1}` +
        (label ? ` (${label})` : ''),
      lx: spot.x,
      ly: spot.y,
      bendAxis: found.axis,
      bendAt: found.at,
    });
    const list = targets.get(a.id) ?? [];
    list.push(b.id);
    targets.set(a.id, list);
  });

  nodes.forEach((n, i) => {
    const src = flow.nodes[i];
    const to = (targets.get(n.id) ?? []).map((id) => {
      const k = nodes.findIndex((m) => m.id === id);
      return `${names[nodes[k].type]} ${k + 1}`;
    });
    n.aria =
      `${names[n.type]} ${i + 1}: ${(src.title || labels.empty).replace(/\s+/g, ' ')}` +
      (to.length ? `, ${labels.to} ${to.join('; ')}` : '');
  });

  if (!nodes.length) return empty;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  };
  nodes.forEach((n) => {
    grow(n.cx - n.w / 2, n.cy - n.h / 2, n.cx + n.w / 2, n.cy + n.h / 2);
    for (const side of [n.params, n.equip]) {
      if (!side) continue;
      const width = side.width,
        x = side.lines[0].x;
      const top = side.lines[0].y - side.lh / 2,
        bottom = side.lines[side.lines.length - 1].y + side.lh / 2;
      if (side.anchor === 'end') grow(x - width, top, x, bottom);
      else grow(x, top, x + width, bottom);
    }
  });
  edges.forEach((e) => {
    for (const [x, y] of e.pts) grow(x, y, x, y);
    if (e.label) grow(e.lx - 20, e.ly - 10, e.lx + 20, e.ly + 10);
  });
  return {
    nodes,
    edges,
    bounds: {
      x: minX - MARGIN,
      y: minY - MARGIN,
      w: maxX - minX + 2 * MARGIN,
      h: maxY - minY + 2 * MARGIN,
    },
  };
}
