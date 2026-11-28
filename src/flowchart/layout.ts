// Pure flowchart layout. No DOM here, so the server test build can import it.
// Node x,y are the CENTER of the node.

export type NodeType = 'step' | 'decision' | 'product';
export interface FlowNode { id: string; type: NodeType; x: number; y: number; title: string; params: string; equip: string; w?: number }
export interface FlowEdge { id: string; fromId: string; toId: string; label: '' | 'yes' | 'no' }
export interface Flow { v: 1; nodes: FlowNode[]; edges: FlowEdge[] }

export interface Labels { yes: string; no: string; step: string; decision: string; product: string; to: string; empty: string }
export type Measure = (text: string) => number;

export interface TextLine { text: string; x: number; y: number }
export interface SideText { lines: TextLine[]; anchor: 'start' | 'end' }
export interface SceneNode {
  id: string; type: NodeType; cx: number; cy: number; w: number; h: number;
  lines: TextLine[]; params: SideText | null; equip: SideText | null; aria: string;
}
export interface SceneEdge { id: string; x1: number; y1: number; x2: number; y2: number; label: string; lx: number; ly: number; aria: string }
export interface Bounds { x: number; y: number; w: number; h: number }
export interface Scene { nodes: SceneNode[]; edges: SceneEdge[]; bounds: Bounds }

export const LINE = 18;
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

const TYPES: NodeType[] = ['step', 'decision', 'product'];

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

/** Where the line from center (cx,cy) toward (dx,dy) leaves the node outline, as a fraction of that vector. */
function exitFraction(type: NodeType, w: number, h: number, dx: number, dy: number): number {
  const hw = w / 2, hh = h / 2, ax = Math.abs(dx), ay = Math.abs(dy);
  if (type === 'step') return Math.min(ax ? hw / ax : Infinity, ay ? hh / ay : Infinity);
  return 1 / (ax / hw + ay / hh);
}

export function buildScene(input: unknown, labels: Labels, measure: Measure): Scene {
  const empty: Scene = { nodes: [], edges: [], bounds: { x: 0, y: 0, w: 0, h: 0 } };
  if (!flowReadable(input)) return empty;
  const flow = input;
  const names: Record<NodeType, string> = { step: labels.step, decision: labels.decision, product: labels.product };

  const nodes: SceneNode[] = flow.nodes.map(n => {
    const title = typeof n.title === 'string' ? n.title : '';
    let w: number, h: number, lines: string[];
    if (n.type === 'step') {
      w = widthOf(n, STEP_W);
      lines = wrapText(title, w - 2 * PAD, measure);
      h = Math.max(48, lines.length * LINE + 2 * PAD);
    } else {
      w = widthOf(n, DIAMOND_W);
      lines = wrapText(title, w / 2 - 8, measure);
      h = Math.max(100, lines.length * LINE * 2 + 16);
    }
    const isStep = n.type === 'step';
    return {
      id: n.id, type: n.type, cx: n.x, cy: n.y, w, h,
      lines: block(lines, n.x, n.y),
      params: isStep ? sideText(n.params as string, n.x - w / 2 - SIDE_GAP, n.y, 'end', measure) : null,
      equip: isStep ? sideText(n.equip as string, n.x + w / 2 + SIDE_GAP, n.y, 'start', measure) : null,
      aria: ''
    };
  });
  const byId = new Map(nodes.map(n => [n.id, n]));

  const edges: SceneEdge[] = [];
  const pairs = new Set(flow.edges.map(e => `${e.fromId}>${e.toId}`));
  const targets = new Map<string, string[]>();
  flow.edges.forEach(e => {
    const a = byId.get(e.fromId), b = byId.get(e.toId);
    if (!a || !b) return;
    const dx = b.cx - a.cx, dy = b.cy - a.cy;
    if (dx === 0 && dy === 0) return;
    const ta = exitFraction(a.type, a.w, a.h, dx, dy), tb = exitFraction(b.type, b.w, b.h, dx, dy);
    if (ta + tb >= 1) return; // boxes overlap: no room for an arrow
    const len = Math.hypot(dx, dy);
    // Two arrows between the same nodes (a loop back) are shifted apart so they do not overlap.
    const shift = pairs.has(`${e.toId}>${e.fromId}`) ? 10 : 0;
    const sx = (-dy / len) * shift, sy = (dx / len) * shift;
    const x1 = a.cx + dx * ta + sx, y1 = a.cy + dy * ta + sy, x2 = b.cx - dx * tb + sx, y2 = b.cy - dy * tb + sy;
    const label = e.label === 'yes' ? labels.yes : e.label === 'no' ? labels.no : '';
    const ia = flow.nodes.findIndex(n => n.id === e.fromId), ib = flow.nodes.findIndex(n => n.id === e.toId);
    edges.push({
      id: e.id, x1, y1, x2, y2, label,
      aria: `${names[a.type]} ${ia + 1} ${labels.to} ${names[b.type]} ${ib + 1}` + (label ? ` (${label})` : ''),
      lx: (x1 + x2) / 2 + (-dy / len) * 12, ly: (y1 + y2) / 2 + (dx / len) * 12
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
  edges.forEach(e => { if (e.label) grow(e.lx - 20, e.ly - 10, e.lx + 20, e.ly + 10); });
  return {
    nodes, edges,
    bounds: { x: minX - MARGIN, y: minY - MARGIN, w: maxX - minX + 2 * MARGIN, h: maxY - minY + 2 * MARGIN }
  };
}
