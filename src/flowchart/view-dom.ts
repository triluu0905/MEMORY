import { btnNames } from '../ui/button';
import { FONT } from './render.js';

// Small DOM helpers of the flowchart panel: text measuring, elements, buttons, icons.

const measureCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
export function measure(text: string): number {
  const hit = measureCache.get(text);
  if (hit !== undefined) return hit;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  let width = text.length * 7.5;
  if (measureCtx) {
    measureCtx.font = `11.2px ${FONT}`;
    width = measureCtx.measureText(text).width;
  }
  if (measureCache.size > 5000) measureCache.clear();
  measureCache.set(text, width);
  return width;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  content?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

export type IconName = 'start' | 'step' | 'product' | 'undo' | 'redo' | 'fit' | 'layout' | 'align';
const ICONS: Record<IconName, string[]> = {
  step: ['M3 7h18v10H3z'],
  start: ['M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6z'],
  product: ['M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6z'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  redo: ['M15 14l5-5-5-5', 'M20 9H10a6 6 0 0 0 0 12h3'],
  align: ['M12 2v20', 'M7 5h10v4H7z', 'M5 15h14v4H5z'],
  layout: ['M9 3h6v5H9z', 'M3 16h6v5H3z', 'M15 16h6v5h-6z', 'M12 8v4', 'M6 16v-4h12v4'],
  fit: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
};
// Small outline icon, built node by node with createElementNS.
export function icon_(name: IconName): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

export const button = (label: string, cls = btnNames(['sm'])) => {
  const b = h('button', cls, label);
  b.type = 'button';
  return b;
};

/** Box id of a drawn element, or '' when it has none. */
export const idOf = (el: Element | null) => (el as HTMLElement | null)?.dataset?.id ?? '';
