import type { Scene, SceneNode, SideText, TextLine } from './layout.js';

// SVG is built only with createElementNS, setAttribute and textContent.
// User text never goes through innerHTML, so tags in titles stay plain text (spec item 25).

const NS = 'http://www.w3.org/2000/svg';
const INK = '#15302c';
const MUTED = '#4b6661';
const LINEC = '#2f6f63';
const FILL = '#f3faf8';
export const FONT = 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name);
  for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
  return node;
}

function text(lines: TextLine[], anchor: string, fill: string): SVGTextElement {
  const t = el('text', { fill, 'text-anchor': anchor, 'dominant-baseline': 'central', 'font-size': 14 });
  for (const line of lines) {
    const span = el('tspan', { x: line.x, y: line.y });
    span.textContent = line.text;
    t.appendChild(span);
  }
  return t;
}

function shape(n: SceneNode, selected: boolean): SVGElement[] {
  const stroke = selected ? SEL : LINEC, sw = selected ? 3 : 1.5;
  const l = n.cx - n.w / 2, t = n.cy - n.h / 2;
  if (n.type === 'step') {
    return [el('rect', { x: l, y: t, width: n.w, height: n.h, rx: 6, fill: FILL, stroke, 'stroke-width': sw })];
  }
  const points = (inset: number) =>
    `${n.cx},${t + inset} ${l + n.w - inset * 1.6},${n.cy} ${n.cx},${t + n.h - inset} ${l + inset * 1.6},${n.cy}`;
  const outer = el('polygon', { points: points(0), fill: n.type === 'product' ? '#e5f4ef' : FILL, stroke, 'stroke-width': sw });
  // Product has a double outline so it differs from a decision by shape, not only by color.
  return n.type === 'product'
    ? [outer, el('polygon', { points: points(6), fill: 'none', stroke, 'stroke-width': 1.5 })]
    : [outer];
}

function side(s: SideText | null): SVGElement | null {
  return s ? text(s.lines, s.anchor, MUTED) : null;
}

export interface RenderOptions {
  background?: boolean;
  /** Editing: nodes and arrows can take focus, arrows get a wide invisible hit area. */
  interactive?: boolean;
  selectedNode?: string | null;
  selectedEdge?: string | null;
}
const SEL = '#2563eb';

export function renderScene(scene: Scene, options: RenderOptions = {}): SVGSVGElement {
  const b = scene.bounds;
  const svg = el('svg', {
    xmlns: NS, viewBox: `${b.x} ${b.y} ${b.w} ${b.h}`, width: b.w, height: b.h,
    'font-family': FONT, role: 'group'
  });
  const defs = el('defs');
  const marker = el('marker', { id: 'flow-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse' });
  marker.appendChild(el('path', { d: 'M0 0L10 5L0 10z', fill: LINEC }));
  defs.appendChild(marker);
  svg.appendChild(defs);
  if (options.background) svg.appendChild(el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: '#ffffff' }));

  const edges = el('g', { class: 'flow-edges' });
  for (const e of scene.edges) {
    const chosen = e.id === options.selectedEdge;
    edges.appendChild(el('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: chosen ? SEL : LINEC, 'stroke-width': chosen ? 3 : 1.5, 'marker-end': 'url(#flow-arrow)', 'data-vis': e.id }));
    if (options.interactive) {
      edges.appendChild(el('line', {
        x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: 'transparent', 'stroke-width': 16, 'data-edge': e.id,
        tabindex: 0, role: 'button', 'aria-label': e.aria, style: 'cursor:pointer;outline:none'
      }));
    }
    if (e.label) {
      const t = el('text', {
        x: e.lx, y: e.ly, fill: INK, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 13,
        'font-weight': 600, stroke: '#ffffff', 'stroke-width': 4, 'paint-order': 'stroke', 'data-lbl': e.id
      });
      t.textContent = e.label;
      edges.appendChild(t);
    }
  }
  svg.appendChild(edges);

  const nodes = el('g', { class: 'flow-nodes' });
  for (const n of scene.nodes) {
    const chosen = n.id === options.selectedNode;
    const g = el('g', { 'data-id': n.id, role: options.interactive ? 'button' : 'img', 'aria-label': n.aria });
    if (options.interactive) { g.setAttribute('tabindex', '0'); g.setAttribute('style', 'cursor:move;outline:none'); }
    for (const s of shape(n, chosen)) g.appendChild(s);
    g.appendChild(text(n.lines, 'middle', INK));
    for (const s of [side(n.params), side(n.equip)]) if (s) g.appendChild(s);
    if (options.interactive && chosen) {
      // Drag from this dot to another node to draw an arrow. The side form has a keyboard version.
      const hy = n.cy + n.h / 2 + 16;
      g.appendChild(el('circle', { cx: n.cx, cy: hy, r: 9, fill: SEL, stroke: '#ffffff', 'stroke-width': 2, 'data-handle': n.id, style: 'cursor:crosshair' }));
      g.appendChild(el('path', { d: `M${n.cx - 4} ${hy}H${n.cx + 4}M${n.cx} ${hy - 4}V${hy + 4}`, stroke: '#ffffff', 'stroke-width': 2, 'pointer-events': 'none' }));
    }
    nodes.appendChild(g);
  }
  svg.appendChild(nodes);
  return svg;
}
