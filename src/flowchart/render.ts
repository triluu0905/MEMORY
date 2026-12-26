import { edgePath, type Scene, type SceneNode, type SideText, type TextLine } from './layout.js';

// SVG is built only with createElementNS, setAttribute and textContent.
// User text never goes through innerHTML, so tags in titles stay plain text (spec item 25).

const NS = 'http://www.w3.org/2000/svg';
const INK = '#15302c';
const MUTED = '#4b6661';
const LINEC = '#2f6f63';
const FILL = '#f3faf8';
export const FONT = 'system-ui, -apple-system, "Segoe UI", Arial, sans-serif';

function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name);
  for (const key of Object.keys(attrs)) node.setAttribute(key, String(attrs[key]));
  return node;
}

function text(lines: TextLine[], anchor: string, fill: string, size: number): SVGTextElement {
  const t = el('text', {
    fill,
    'text-anchor': anchor,
    'dominant-baseline': 'central',
    'font-size': size,
  });
  for (const line of lines) {
    const span = el('tspan', { x: line.x, y: line.y });
    span.textContent = line.text;
    t.appendChild(span);
  }
  return t;
}

function shape(n: SceneNode, selected: boolean, color: string | null): SVGElement[] {
  const stroke = selected ? SEL : (color ?? LINEC),
    sw = selected ? 3 : 1.5;
  const l = n.cx - n.w / 2,
    t = n.cy - n.h / 2;
  // Step: plain rectangle with square corners.
  if (n.type === 'step') {
    return [
      el('rect', {
        x: l,
        y: t,
        width: n.w,
        height: n.h,
        fill: color ? tint(color) : FILL,
        stroke,
        'stroke-width': sw,
      }),
    ];
  }
  // Input material, result and the legacy decision: one oval. The result keeps its pale green fill.
  return [
    el('ellipse', {
      cx: n.cx,
      cy: n.cy,
      rx: n.w / 2,
      ry: n.h / 2,
      fill: n.type === 'product' ? '#e5f4ef' : FILL,
      stroke,
      'stroke-width': sw,
    }),
  ];
}

function side(s: SideText | null, size: number): SVGElement | null {
  return s ? text(s.lines, s.anchor, MUTED, size) : null;
}

/** Pale version of a #RRGGBB color, used as the fill of a colored step box. */
function tint(hex: string): string {
  const n = parseInt(hex.slice(1), 16),
    m = (v: number) => Math.round(v + (255 - v) * 0.88);
  return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
}

export interface RenderOptions {
  /** Color (#RRGGBB) of a process step, or null for the default look. */
  stepColor?: (stepId: string) => string | null;
  background?: boolean;
  /** Editing: nodes and arrows can take focus, arrows get a wide invisible hit area. */
  interactive?: boolean;
  selectedNode?: string | null;
  /** Several boxes picked together: outlined like a selected box, but no plus dot. */
  markedNodes?: ReadonlySet<string>;
  selectedEdge?: string | null;
}
const SEL = '#2563eb';

export function renderScene(scene: Scene, options: RenderOptions = {}): SVGSVGElement {
  const b = scene.bounds;
  const svg = el('svg', {
    xmlns: NS,
    viewBox: `${b.x} ${b.y} ${b.w} ${b.h}`,
    width: b.w,
    height: b.h,
    'font-family': FONT,
    role: 'group',
  });
  const defs = el('defs');
  const marker = el('marker', {
    id: 'flow-arrow',
    viewBox: '0 0 10 10',
    refX: 9,
    refY: 5,
    markerWidth: 8,
    markerHeight: 8,
    orient: 'auto-start-reverse',
  });
  marker.appendChild(el('path', { d: 'M0 0L10 5L0 10z', fill: LINEC }));
  defs.appendChild(marker);
  svg.appendChild(defs);
  if (options.background)
    svg.appendChild(el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: '#ffffff' }));

  const edges = el('g', { class: 'flow-edges' });
  for (const e of scene.edges) {
    const chosen = e.id === options.selectedEdge;
    const d = edgePath(e.pts);
    edges.appendChild(
      el('path', {
        d,
        fill: 'none',
        stroke: chosen ? SEL : LINEC,
        'stroke-width': chosen ? 3 : 1.5,
        'marker-end': 'url(#flow-arrow)',
        'data-vis': e.id,
      }),
    );
    if (options.interactive) {
      edges.appendChild(
        el('path', {
          d,
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': 16,
          'data-edge': e.id,
          tabindex: 0,
          role: 'button',
          'aria-label': e.aria,
          style: 'cursor:pointer;outline:none',
        }),
      );
    }
    if (e.label) {
      const t = el('text', {
        x: e.lx,
        y: e.ly,
        fill: INK,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': 10.4,
        'font-weight': 600,
        stroke: '#ffffff',
        'stroke-width': 4,
        'paint-order': 'stroke',
        'data-lbl': e.id,
      });
      t.textContent = e.label;
      edges.appendChild(t);
    }
  }
  svg.appendChild(edges);

  const nodes = el('g', { class: 'flow-nodes' });
  for (const n of scene.nodes) {
    const chosen = n.id === options.selectedNode;
    const g = el('g', {
      'data-id': n.id,
      role: options.interactive ? 'button' : 'img',
      'aria-label': n.aria,
    });
    if (options.interactive) {
      g.setAttribute('tabindex', '0');
      g.setAttribute('style', 'cursor:move;outline:none');
    }
    for (const s of shape(
      n,
      chosen || !!options.markedNodes?.has(n.id),
      n.stepId && options.stepColor ? options.stepColor(n.stepId) : null,
    ))
      g.appendChild(s);
    g.appendChild(text(n.lines, 'middle', INK, n.fs));
    for (const s of [side(n.params, n.fs), side(n.equip, n.fs)]) if (s) g.appendChild(s);
    if (options.interactive && chosen) {
      // Drag from this dot to another node to draw an arrow. The side form has a keyboard version.
      const hy = n.cy + n.h / 2 + 16;
      g.appendChild(
        el('circle', {
          cx: n.cx,
          cy: hy,
          r: 9,
          fill: SEL,
          stroke: '#ffffff',
          'stroke-width': 2,
          'data-handle': n.id,
          style: 'cursor:crosshair',
        }),
      );
      g.appendChild(
        el('path', {
          d: `M${n.cx - 4} ${hy}H${n.cx + 4}M${n.cx} ${hy - 4}V${hy + 4}`,
          stroke: '#ffffff',
          'stroke-width': 2,
          'pointer-events': 'none',
        }),
      );
    }
    nodes.appendChild(g);
  }
  svg.appendChild(nodes);

  const picked =
    options.interactive && options.selectedEdge
      ? scene.edges.find((e) => e.id === options.selectedEdge)
      : null;
  if (picked) {
    // Round ends: drag onto another box to reconnect. Square: drag to move the adjustable run of the arrow.
    const handles = el('g', { class: 'flow-edge-handles' });
    for (const [end, x, y] of [
      ['from', picked.x1, picked.y1],
      ['to', picked.x2, picked.y2],
    ] as const) {
      handles.appendChild(
        el('circle', {
          cx: x,
          cy: y,
          r: 7,
          fill: '#ffffff',
          stroke: SEL,
          'stroke-width': 2.5,
          'data-ehandle': end,
          'data-eid': picked.id,
          style: 'cursor:grab',
        }),
      );
    }
    if (picked.bendAt && picked.bendAxis) {
      const [bx, by] = picked.bendAt;
      handles.appendChild(
        el('rect', {
          x: bx - 6,
          y: by - 6,
          width: 12,
          height: 12,
          rx: 2,
          fill: SEL,
          stroke: '#ffffff',
          'stroke-width': 2,
          'data-bend': picked.id,
          'data-axis': picked.bendAxis,
          style: picked.bendAxis === 'y' ? 'cursor:ns-resize' : 'cursor:ew-resize',
        }),
      );
    }
    svg.appendChild(handles);
  }
  return svg;
}
