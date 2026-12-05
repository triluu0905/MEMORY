import { buildScene, edgePath, routeEdge, flowIsEmpty, flowReadable, type Flow, type FlowEdge, type FlowNode, type Labels, type NodeType, type Scene, type SceneNode } from './layout.js';
import { exportPdf, exportPng } from './export.js';
import { renderScene, FONT } from './render.js';
import { addNode, autoLayout, cloneFlow, connect, copyNodes, deleteEdge, deleteNode, deleteNodes, moveNodes, pasteSnippet, reconnectEdge, setEdgeBend, emptyFlow, EDIT_LIMITS, History, moveNode, resizeNode, setText, swapLabel, widthOfNode, widthRange, type ModelError, type Result, type Snippet, type TextField } from './model.js';

// Flowchart panel. View: pan by dragging, zoom by wheel or pinch, "Fit" button (tier B).
// Edit: add, move, connect, edit text, undo and redo (tier C). Editing is off on phones and for viewers.

export interface EditText {
  addStart: string; addStep: string; addProduct: string; undo: string; redo: string;
  emptyHint: string; selectHint: string; nodeTitle: string; params: string; equip: string;
  connectTo: string; connectNone: string; size: string; smaller: string; larger: string; shortcuts: string; outgoing: string; noExits: string;
  autoLayout: string; groupSelected: string; deleteNode: string; deleteEdge: string; swap: string; resetRoute: string; routeHint: string; side: string;
  errors: Record<ModelError, string>;
}
export interface ViewText {
  title: string; sample: string; close: string; fit: string; zoomIn: string; zoomOut: string; png: string; pdf: string;
  empty: string; damaged: string; emptyExport: string; desktopOnly: string; exportFailed: string; canvas: string;
  labels: Labels; edit: EditText;
}
export interface Editable {
  /** Called with the new flow after every change, or null when no node is left. */
  onChange: (flow: Flow | null) => void;
  /** Listen to save status while the panel is open. Returns a function that stops listening. */
  subscribeStatus: (listener: (message: string, failed?: boolean) => void) => () => void;
}
export interface ViewInput {
  code: string; flow: unknown; narrow: boolean; text: ViewText; onClose?: () => void; toast: (message: string) => void;
  editable?: Editable;
  /** Color (#RRGGBB) of a process step, or null for the default look. */
  stepColor?: (stepId: string) => string | null;
  /** Draw inside this element instead of a modal panel: no overlay, no close button, no Escape handler. */
  mount?: HTMLElement;
}

const MIN_SCALE = 0.1, MAX_SCALE = 3, MAX_FIT = 1.5;
const measureCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
function measure(text: string): number {
  const hit = measureCache.get(text);
  if (hit !== undefined) return hit;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  let width = text.length * 7.5;
  if (measureCtx) { measureCtx.font = `11.2px ${FONT}`; width = measureCtx.measureText(text).width; }
  if (measureCache.size > 5000) measureCache.clear();
  measureCache.set(text, width);
  return width;
}

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, content?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

let current: { embedded?: boolean; shade: HTMLElement; restore: HTMLElement | null; onKey: (e: KeyboardEvent) => void; onClose?: () => void; dispose: () => void } | null = null;

export function closeFlowView(): void {
  if (!current) return;
  const c = current;
  current = null;
  document.removeEventListener('keydown', c.onKey, true);
  c.dispose();
  if (c.embedded) c.shade.replaceChildren(); else c.shade.remove();
  c.restore?.focus();
  c.onClose?.();
}

type IconName = 'start' | 'step' | 'product' | 'undo' | 'redo' | 'fit' | 'layout';
const ICONS: Record<IconName, string[]> = {
  step: ['M4 7h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z'],
  start: ['M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6z'],
  product: ['M12 3l9 9-9 9-9-9z'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  redo: ['M15 14l5-5-5-5', 'M20 9H10a6 6 0 0 0 0 12h3'],
  layout: ['M9 3h6v5H9z', 'M3 16h6v5H3z', 'M15 16h6v5h-6z', 'M12 8v4', 'M6 16v-4h12v4'],
  fit: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
};
// Small outline icon, built node by node with createElementNS.
function icon_(name: IconName): SVGSVGElement {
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
  for (const d of ICONS[name]) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}

type Selection = { kind: 'node' | 'edge'; id: string } | null;
/** Copied boxes. Lives outside the view so a copy can be pasted into another sample's flowchart. */
let clipboard: { snippet: Snippet; pastes: number } | null = null;

function dropRemovedTypes(flow: unknown): unknown {
  const f = flow as { nodes?: unknown } | null;
  if (!f || !Array.isArray(f.nodes)) return flow;
  return { ...f, nodes: f.nodes.map(n => (n && (n as { type?: unknown }).type === 'separation' ? { ...n, type: 'step' } : n)) };
}

export function openFlowView(input: ViewInput): void {
  closeFlowView();
  const { text } = input;
  const tx = text.edit;
  const embedded = !!input.mount;
  const shade = input.mount ?? h('div', 'flow-shade on');
  const panel = h('section', embedded ? 'flow-panel flow-embed' : 'flow-panel');
  if (!embedded) {
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
  }
  panel.setAttribute('aria-label', `${text.title} ${input.code}`);

  const head = h('div', 'flow-head');
  const titles = h('div', '');
  titles.append(h('small', '', text.title), h('h2', '', `${text.sample} ${input.code}`));
  const close = h('button', 'history-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', text.close);
  head.append(titles, close);

  // Triangles (removed type) saved earlier open as plain step boxes, so no box is lost.
  const stored = dropRemovedTypes(input.flow);
  const readable = stored == null || flowReadable(stored);
  const editing = !!input.editable && readable && !input.narrow;
  let flow: Flow = flowReadable(stored) ? cloneFlow(stored) : emptyFlow();
  const history = new History();
  let selection: Selection = null;
  /** Two or more boxes picked together (Shift+click, Shift+drag, Cmd/Ctrl+A). Empty when one box or none is picked. */
  let marked = new Set<string>();
  let scene: Scene = buildScene(flow, text.labels, measure);
  const blankNow = () => !readable || flowIsEmpty(flow);

  const tools = h('div', 'flow-tools');
  const button = (label: string, cls = 'btn sm') => { const b = h('button', cls, label); b.type = 'button'; return b; };
  const iconBtn = (icon: IconName, label: string) => {
    const b = button('', 'btn sm icon');
    b.append(icon_(icon));
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  };
  const textBtn = (shown: string, label: string) => { const b = button(shown); b.setAttribute('aria-label', label); b.title = label; return b; };
  const sep = () => { const s = h('span', 'flow-sep'); s.setAttribute('aria-hidden', 'true'); return s; };
  const fit = iconBtn('fit', text.fit), zin = textBtn('+', text.zoomIn), zout = textBtn('\u2212', text.zoomOut);
  const png = textBtn('PNG', text.png), pdf = textBtn('PDF', text.pdf);
  const addButtons: Record<'start' | 'step' | 'product', HTMLButtonElement> = {
    start: iconBtn('start', tx.addStart), step: iconBtn('step', tx.addStep), product: iconBtn('product', tx.addProduct),
  };
  const undoBtn = iconBtn('undo', tx.undo), redoBtn = iconBtn('redo', tx.redo), layoutBtn = iconBtn('layout', tx.autoLayout);
  const status = h('span', 'flow-status');
  status.setAttribute('role', 'status');
  if (editing) tools.append(addButtons.start, addButtons.step, addButtons.product, sep(), undoBtn, redoBtn, layoutBtn, sep());
  tools.append(fit, zout, zin, sep(), png, pdf);
  if (editing) tools.append(status);

  const note = h('p', 'flow-note');
  const body = h('div', 'flow-body');
  const stage = h('div', 'flow-stage');
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', text.canvas);
  const side = h('aside', 'flow-side');
  side.setAttribute('aria-label', tx.side);
  body.append(stage);
  if (editing) body.append(side);
  if (embedded) panel.append(tools, note, body); else panel.append(head, tools, note, body);

  const updateNote = () => {
    const notes: string[] = [];
    if (!readable && input.flow != null) notes.push(text.damaged);
    else if (blankNow()) notes.push(editing ? tx.emptyHint : text.empty);
    if (blankNow()) notes.push(text.emptyExport);
    if (input.narrow) notes.push(text.desktopOnly);
    note.textContent = notes.join(' ');
    note.hidden = !notes.length;
    const blank = blankNow();
    for (const b of [png, pdf, fit]) b.disabled = blank;
    if (!editing) { zin.disabled = blank; zout.disabled = blank; }
    undoBtn.disabled = !history.canUndo;
    redoBtn.disabled = !history.canRedo;
  };

  let svg: SVGSVGElement | null = null;
  let view = { x: 0, y: 0, scale: 1 };
  const size = () => ({ w: stage.clientWidth || 1, h: stage.clientHeight || 1 });
  const apply = () => {
    if (!svg) return;
    const { w, h: hh } = size();
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${w / view.scale} ${hh / view.scale}`);
    placeInline();
  };
  const fitView = () => {
    const { w, h: hh } = size(), b = scene.bounds;
    if (!scene.nodes.length) { view = { scale: 1, x: -w / 2, y: -hh / 2 }; apply(); return; }
    const scale = Math.min(MAX_FIT, w / b.w, hh / b.h);
    view = { scale, x: b.x + b.w / 2 - w / scale / 2, y: b.y + b.h / 2 - hh / scale / 2 };
    apply();
  };
  const zoomAt = (px: number, py: number, factor: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
    const wx = view.x + px / view.scale, wy = view.y + py / view.scale;
    view = { scale: next, x: wx - px / next, y: wy - py / next };
    apply();
  };
  const toWorld = (clientX: number, clientY: number) => {
    const r = stage.getBoundingClientRect();
    return { x: view.x + (clientX - r.left) / view.scale, y: view.y + (clientY - r.top) / view.scale };
  };

  const idOf = (el: Element | null) => (el as HTMLElement | null)?.dataset?.id ?? '';
  function redraw(): void {
    const active = document.activeElement as Element | null;
    let focusSel = '';
    if (svg && active && svg.contains(active)) {
      const a = active as SVGElement;
      if (a.dataset.id) focusSel = `[data-id="${CSS.escape(a.dataset.id)}"]`;
      else if (a.dataset.edge) focusSel = `[data-edge="${CSS.escape(a.dataset.edge)}"]`;
    }
    scene = buildScene(flow, text.labels, measure);
    const next = renderScene(scene, {
      interactive: editing,
      stepColor: input.stepColor,
      selectedNode: selection?.kind === 'node' ? selection.id : null,
      markedNodes: marked,
      selectedEdge: selection?.kind === 'edge' ? selection.id : null
    });
    next.removeAttribute('width');
    next.removeAttribute('height');
    next.setAttribute('preserveAspectRatio', 'xMinYMin meet');
    next.setAttribute('class', 'flow-svg');
    if (svg) svg.replaceWith(next); else stage.appendChild(next);
    svg = next;
    apply();
    if (focusSel) (svg.querySelector(focusSel) as SVGElement | null)?.focus({ preventScroll: true });
  }

  // ---- editing -------------------------------------------------------------
  const msg = h('p', 'flow-msg');
  msg.setAttribute('role', 'status');
  const say = (m: string) => { msg.textContent = m; };

  const persist = () => { input.editable?.onChange(flow.nodes.length ? flow : null); };
  /** Apply a model result. `record` keeps the old flow for undo. */
  function commit(r: Result, record = true): boolean {
    if (!r.ok) { say(tx.errors[(r as { error: ModelError }).error]); return false; }
    if (record) history.record(flow);
    flow = r.flow;
    if (selection?.kind === 'node' && !flow.nodes.some(n => n.id === selection!.id)) selection = null;
    if (selection?.kind === 'edge' && !flow.edges.some(e => e.id === selection!.id)) selection = null;
    for (const id of [...marked]) if (!flow.nodes.some(n => n.id === id)) marked.delete(id);
    if (marked.size < 2) marked.clear();
    say('');
    redraw();
    renderSide();
    updateNote();
    persist();
    return true;
  }
  function select(next: Selection, focus = true): void {
    selection = next;
    marked = new Set();
    redraw();
    renderSide();
    if (focus && next) {
      const sel = next.kind === 'node' ? `[data-id="${CSS.escape(next.id)}"]` : `[data-edge="${CSS.escape(next.id)}"]`;
      (svg?.querySelector(sel) as SVGElement | null)?.focus({ preventScroll: true });
    }
  }
  const typeName = (n: FlowNode) => ({ step: text.labels.step, decision: text.labels.decision, product: text.labels.product, start: text.labels.start })[n.type];
  const nameOf = (n: FlowNode) => `${typeName(n)} ${flow.nodes.indexOf(n) + 1}`;
  const describe = (n: FlowNode) => nameOf(n) + (n.title ? `: ${n.title.replace(/\s+/g, ' ').slice(0, 40)}` : '');
  const labelOf = (e: FlowEdge) => (e.label === 'yes' ? text.labels.yes : e.label === 'no' ? text.labels.no : '');

  let textDirty = false;

  // ---- typing a title straight into the box ----------------------------------
  let inline: { id: string; area: HTMLTextAreaElement; dirty: boolean } | null = null;
  /** Put the editor exactly over its box, following zoom, pan and the box growing with its text. */
  function placeInline(): void {
    if (!inline) return;
    const n = scene.nodes.find(m => m.id === inline!.id);
    if (!n) { closeInline(false); return; }
    const k = view.scale, a = inline.area, diamond = n.type !== 'step';
    const w = (diamond ? n.w / 2 : n.w - 12) * k, hgt = n.h * k;
    a.style.width = `${w}px`;
    a.style.height = `${hgt}px`;
    a.style.left = `${(n.cx - view.x) * k - w / 2}px`;
    a.style.top = `${(n.cy - n.h / 2 - view.y) * k}px`;
    a.style.fontSize = `${11.2 * k}px`;
    a.style.lineHeight = `${14.4 * k}px`;
    a.style.paddingTop = `${Math.max(0, (n.h - Math.max(1, n.lines.length) * 14.4) / 2) * k}px`;
  }
  function closeInline(keep: boolean): void {
    const cur = inline;
    if (!cur) return;
    inline = null;
    cur.area.remove();
    if (!keep && cur.dirty) {
      const prev = history.undo(flow);
      if (prev) { flow = prev; redraw(); updateNote(); persist(); }
    }
    textDirty = false;
    renderSide();
    (svg?.querySelector(`[data-id="${CSS.escape(cur.id)}"]`) as SVGElement | null)?.focus({ preventScroll: true });
  }
  function openInline(id: string): void {
    const node = flow.nodes.find(n => n.id === id);
    if (!editing || !node) return;
    closeInline(true);
    if (selection?.kind !== 'node' || selection.id !== id) select({ kind: 'node', id }, false);
    const area = h('textarea', 'flow-inline');
    area.maxLength = EDIT_LIMITS.text;
    area.value = node.title;
    area.setAttribute('aria-label', tx.nodeTitle);
    const state = { id, area, dirty: false };
    inline = state;
    area.addEventListener('input', () => {
      if (!state.dirty) { history.record(flow); state.dirty = true; }
      const r = setText(flow, id, 'title', area.value);
      if (r.ok) { flow = r.flow; redraw(); updateNote(); persist(); }
      placeInline();
    });
    area.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); closeInline(false); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closeInline(true); }
    });
    area.addEventListener('pointerdown', e => e.stopPropagation());
    area.addEventListener('blur', () => { if (inline === state) closeInline(true); });
    stage.append(area);
    placeInline();
    area.focus();
    area.select();
  }
  function field(node: FlowNode, key: TextField, label: string, rows: number): HTMLElement {
    const wrap = h('label', 'flow-field');
    wrap.append(h('span', '', label));
    const area = h('textarea', 'ta');
    area.rows = rows;
    area.maxLength = EDIT_LIMITS.text;
    area.value = node[key];
    area.dataset.field = key;
    area.addEventListener('input', () => {
      if (!textDirty) { history.record(flow); textDirty = true; }
      const r = setText(flow, node.id, key, area.value);
      if (r.ok) { flow = r.flow; redraw(); updateNote(); persist(); }
    });
    area.addEventListener('change', () => { textDirty = false; });
    area.addEventListener('blur', () => { textDirty = false; });
    area.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (textDirty) {
        const prev = history.undo(flow);
        textDirty = false;
        if (prev) { flow = prev; redraw(); updateNote(); persist(); }
      }
      select(selection, true);
      renderSide();
    });
    wrap.append(area);
    return wrap;
  }

  function renderSide(): void {
    if (!editing) return;
    side.replaceChildren();
    side.append(msg);
    if (!selection) { side.append(h('p', 'flow-hint', tx.selectHint)); return; }
    if (selection.kind === 'edge') {
      const e = flow.edges.find(x => x.id === selection!.id);
      const a = e && flow.nodes.find(n => n.id === e.fromId), b = e && flow.nodes.find(n => n.id === e.toId);
      if (!e || !a || !b) return;
      side.append(h('h3', '', `${nameOf(a)} → ${nameOf(b)}${labelOf(e) ? ` (${labelOf(e)})` : ''}`));
      if (e.label) { const s = button(tx.swap); s.onclick = () => commit(swapLabel(flow, e.id)); side.append(s); }
      if (e.bend !== undefined) { const r = button(tx.resetRoute); r.onclick = () => commit(setEdgeBend(flow, e.id, null)); side.append(r); }
      const d = button(tx.deleteEdge, 'btn sm danger'); d.onclick = () => commit(deleteEdge(flow, e.id)); side.append(d);
      side.append(h('p', 'flow-hint', tx.routeHint));
      return;
    }
    const node = flow.nodes.find(n => n.id === selection!.id);
    if (!node) return;
    side.append(h('h3', '', nameOf(node)), field(node, 'title', tx.nodeTitle, 2));
    const sz = h('div', 'flow-field flow-size');
    sz.append(h('span', '', tx.size));
    const smaller = button('−', 'btn sm'), larger = button('+', 'btn sm');
    smaller.setAttribute('aria-label', tx.smaller); larger.setAttribute('aria-label', tx.larger);
    smaller.onclick = () => resizeSelected(-1); larger.onclick = () => resizeSelected(1);
    sz.append(smaller, larger);
    side.append(sz);
    if (node.type === 'step') side.append(field(node, 'params', tx.params, 2), field(node, 'equip', tx.equip, 2));
    if (node.type !== 'product') {
      const box = h('div', 'flow-field');
      box.append(h('span', '', tx.connectTo));
      const pick = h('select', 'flow-pick');
      const none = h('option', '', tx.connectNone);
      none.value = '';
      pick.append(none);
      for (const o of flow.nodes) if (o.id !== node.id) { const op = h('option', '', describe(o)); op.value = o.id; pick.append(op); }
      pick.onchange = () => { const to = pick.value; if (to) commit(connect(flow, node.id, to)); };
      box.append(pick);
      side.append(box);
    }
    const out = flow.edges.filter(e => e.fromId === node.id);
    if (node.type !== 'product') {
      side.append(h('h4', '', tx.outgoing));
      if (!out.length) side.append(h('p', 'flow-hint', tx.noExits));
      for (const e of out) {
        const to = flow.nodes.find(n => n.id === e.toId);
        if (!to) continue;
        const row = h('div', 'flow-exit');
        row.append(h('span', '', `→ ${describe(to)}${labelOf(e) ? ` (${labelOf(e)})` : ''}`));
        if (e.label) { const s = button(tx.swap); s.onclick = () => commit(swapLabel(flow, e.id)); row.append(s); }
        const d = button('×', 'btn sm danger'); d.setAttribute('aria-label', tx.deleteEdge); d.onclick = () => commit(deleteEdge(flow, e.id));
        row.append(d);
        side.append(row);
      }
    }
    const del = button(tx.deleteNode, 'btn sm danger');
    del.onclick = () => commit(deleteNode(flow, node.id));
    side.append(del);
    side.append(h('p', 'flow-hint', tx.shortcuts));
  }

  function resizeSelected(direction: 1 | -1): void {
    if (selection?.kind !== 'node') return;
    const before = flow.nodes.find(n => n.id === selection!.id);
    const r = resizeNode(flow, selection.id, direction);
    if (!before || !r.ok || widthOfNode(r.flow.nodes.find(n => n.id === before.id) as FlowNode) === widthOfNode(before)) return;
    commit(r);
  }
  /** Tab / Shift+Tab or the plus dot: a new box joined to the selected one by an arrow. One undo step.
   *  Without `at` the box goes below; with `at` it goes where the plus dot was dropped. */
  function addLinked(type: NodeType, fromId?: string, at?: { x: number; y: number }): void {
    const id = fromId ?? (selection?.kind === 'node' ? selection.id : '');
    const from = flow.nodes.find(n => n.id === id);
    const drawn = scene.nodes.find(n => n.id === id);
    if (!from || !drawn) return;
    const newH = type === 'step' ? 48 : 100;
    const y = at ? Math.round(at.y) : Math.round(from.y + drawn.h / 2 + newH / 2 + 70);
    let x = at ? Math.round(at.x) : from.x;
    for (let i = 0; i < 40 && flow.nodes.some(n => Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 40); i++) x += widthRange(type).def + 40;
    const added = addNode(flow, type, x, y);
    if (!added.ok || !added.id) { commit(added); return; }
    const joined = connect(added.flow, from.id, added.id);
    if (!joined.ok) { commit(joined); return; }
    if (!commit({ ok: true, flow: joined.flow })) return;
    select({ kind: 'node', id: added.id }, false);
    (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
  }
  /** Click on the plus dot. 1) a box below is already joined: select it. 2) a loose box sits right below: join to it.
   *  3) nothing below: create a step and join. Below = under the box, overlapping its width, within PLUS_REACH px. */
  const PLUS_REACH = 200;
  function plusClick(fromId: string): void {
    const a = scene.nodes.find(n => n.id === fromId);
    if (!a) return;
    const below = scene.nodes
      .filter(n => n.id !== fromId && n.cy - n.h / 2 >= a.cy + a.h / 2 - 1 && n.cy - n.h / 2 - (a.cy + a.h / 2) <= PLUS_REACH && Math.abs(n.cx - a.cx) < (n.w + a.w) / 2)
      .sort((p, q) => p.cy - q.cy);
    const linked = below.find(n => flow.edges.some(e => e.fromId === fromId && e.toId === n.id));
    if (linked) { select({ kind: 'node', id: linked.id }); return; }
    const loose = below[0];
    if (loose) {
      if (commit(connect(flow, fromId, loose.id))) select({ kind: 'node', id: loose.id }, false);
      return;
    }
    addLinked('step', fromId);
  }
  /** L or the toolbar button: arrange the picked boxes, or every box when none are picked. One undo step. */
  function arrange(): void {
    const group = marked.size > 1 ? [...marked] : undefined;
    const r = autoLayout(flow, group, id => scene.nodes.find(n => n.id === id)?.h ?? 60);
    if (!r.ok) return;
    const moved = r.flow.nodes.some((n, i) => n.x !== flow.nodes[i].x || n.y !== flow.nodes[i].y);
    if (!moved) return;
    if (commit(r) && !group) fitView();
  }
  /** Pick several boxes together. One box falls back to a normal selection. */
  function markGroup(ids: Iterable<string>): void {
    const set = new Set([...ids].filter(id => flow.nodes.some(n => n.id === id)));
    if (set.size < 2) { select(set.size ? { kind: 'node', id: [...set][0] } : null, false); return; }
    selection = null;
    marked = set;
    redraw();
    renderSide();
    say(tx.groupSelected.replace('{n}', String(set.size)));
    stage.focus();
  }
  /** Cmd/Ctrl+C: the picked boxes (or the single selected box) and the arrows between them. */
  function copySelected(): void {
    const ids = marked.size > 1 ? [...marked] : selection?.kind === 'node' ? [selection.id] : [];
    const snippet = copyNodes(flow, ids);
    if (snippet) clipboard = { snippet, pastes: 0 };
  }
  /** Cmd/Ctrl+V: a copy a little lower and to the right each time, picked so it can be moved at once. One undo step. */
  function pasteCopied(): void {
    if (!clipboard) return;
    clipboard.pastes += 1;
    const r = pasteSnippet(flow, clipboard.snippet, 40 * clipboard.pastes, 40 * clipboard.pastes);
    if (!commit(r) || !r.ok || !r.ids) return;
    markGroup(r.ids);
  }
  function addAtCenter(type: NodeType): void {
    const { w, h: hh } = size();
    let x = Math.round(view.x + w / (2 * view.scale)), y = Math.round(view.y + hh / (2 * view.scale));
    for (let i = 0; i < 40 && flow.nodes.some(n => Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 40); i++) { x += 40; y += 40; }
    const r = addNode(flow, type, x, y);
    if (!commit(r) || !r.ok || !r.id) return;
    select({ kind: 'node', id: r.id }, false);
    (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
  }
  function undo(): void {
    const prev = history.undo(flow);
    if (prev) { flow = prev; afterHistory(); }
  }
  function redo(): void {
    const next = history.redo(flow);
    if (next) { flow = next; afterHistory(); }
  }
  function afterHistory(): void {
    textDirty = false;
    if (selection?.kind === 'node' && !flow.nodes.some(n => n.id === selection!.id)) selection = null;
    if (selection?.kind === 'edge' && !flow.edges.some(e => e.id === selection!.id)) selection = null;
    say('');
    redraw();
    renderSide();
    updateNote();
    persist();
  }

  if (editing) {
    addButtons.step.onclick = () => addAtCenter('step');
    addButtons.start.onclick = () => addAtCenter('start');
    addButtons.product.onclick = () => addAtCenter('product');
    layoutBtn.onclick = () => { arrange(); stage.focus(); };
    undoBtn.onclick = undo;
    redoBtn.onclick = redo;
  }

  // ---- pointer: pan, drag a node, connect ----------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  type Drag =
    | { kind: 'node'; id: string; startFlow: Flow; ox: number; oy: number; px: number; py: number; moved: boolean; x0: number; y0: number; target: { x: number; y: number } | null; frame: number; group: string[]; starts: Map<string, { x: number; y: number }> }
    | { kind: 'connect'; from: string; line: SVGPathElement | null; moved: number; px: number; py: number }
    | { kind: 'reconnect'; id: string; end: 'from' | 'to'; line: SVGPathElement | null; moved: number; px: number; py: number }
    | { kind: 'bend'; id: string; axis: 'x' | 'y'; startFlow: Flow; moved: boolean; px: number; py: number }
    | { kind: 'marquee'; x0: number; y0: number; rect: SVGRectElement | null; moved: number }
    | { kind: 'pan'; moved: number };
  let drag: Drag | null = null;
  type NodeDrag = Extract<Drag, { kind: 'node' }>;

  /** A dashed elbow from a box to the pointer (or from the pointer to a box). Hidden while the two would overlap. */
  function showPreview(d: { line: SVGPathElement | null }, from: SceneNode | null, to: SceneNode | null, p: { x: number; y: number }, label: '' | 'yes' | 'no' = ''): void {
    if (!svg) return;
    if (!d.line) {
      d.line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      d.line.setAttribute('fill', 'none');
      d.line.setAttribute('stroke', '#2563eb');
      d.line.setAttribute('stroke-width', '2');
      d.line.setAttribute('stroke-dasharray', '6 4');
      d.line.setAttribute('pointer-events', 'none');
      svg.appendChild(d.line);
    }
    const ghost = { cx: p.x, cy: p.y, w: 2, h: 2 };
    const pts = from ? routeEdge(from, ghost, label, from.type === 'decision') : to ? routeEdge(ghost, to, label, false) : null;
    d.line.setAttribute('d', pts ? edgePath(pts) : '');
  }

  /** At most one update per screen frame, however many pointer events arrive. */
  function scheduleDragFrame(d: NodeDrag): void {
    if (!d.frame) d.frame = requestAnimationFrame(() => applyDrag(d));
  }
  /**
   * Move the dragged box by a transform and only re-aim the arrows that touch it. The SVG is not rebuilt
   * while dragging (that was the jank); the full redraw happens once when the pointer is released.
   * `d.x0,d.y0` is where the box is currently drawn.
   */
  function applyDrag(d: NodeDrag): void {
    d.frame = 0;
    const t = d.target, node = flow.nodes.find(n => n.id === d.id);
    if (!t || !node || !svg) return;
    const lim = EDIT_LIMITS.coordinate;
    if (d.group.length > 1) {
      // A group moves together; the whole picture is redrawn (fine for a few dozen boxes).
      const s0 = d.starts.get(d.id), dx = Math.round(t.x) - (s0?.x ?? node.x), dy = Math.round(t.y) - (s0?.y ?? node.y);
      for (const id of d.group) {
        const n = flow.nodes.find(m => m.id === id), o = d.starts.get(id);
        if (n && o) { n.x = Math.max(-lim, Math.min(lim, o.x + dx)); n.y = Math.max(-lim, Math.min(lim, o.y + dy)); }
      }
      redraw();
      return;
    }
    node.x = Math.max(-lim, Math.min(lim, Math.round(t.x)));
    node.y = Math.max(-lim, Math.min(lim, Math.round(t.y)));
    const next = buildScene(flow, text.labels, measure);
    // An arrow that appears or disappears (boxes start or stop overlapping) needs a real rebuild.
    if (next.edges.map(e => e.id).join('|') !== scene.edges.map(e => e.id).join('|')) {
      redraw();
      d.x0 = node.x; d.y0 = node.y;
      return;
    }
    scene = next;
    svg.querySelector(`[data-id="${CSS.escape(d.id)}"]`)?.setAttribute('transform', `translate(${node.x - d.x0} ${node.y - d.y0})`);
    const byId = new Map<string, Element[]>();
    svg.querySelectorAll('[data-vis],[data-edge],[data-lbl]').forEach(el => {
      const id = el.getAttribute('data-vis') ?? el.getAttribute('data-edge') ?? el.getAttribute('data-lbl') ?? '';
      const list = byId.get(id); if (list) list.push(el); else byId.set(id, [el]);
    });
    for (const e of next.edges) {
      for (const el of byId.get(e.id) ?? []) {
        if (el.tagName === 'text') { el.setAttribute('x', String(e.lx)); el.setAttribute('y', String(e.ly)); }
        else el.setAttribute('d', edgePath(e.pts));
      }
    }
  }

  stage.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); drag = { kind: 'pan', moved: 99 }; return; }
    const target = e.target as Element;
    if (editing) {
      const handle = target.closest('[data-handle]');
      const endHandle = target.closest('[data-ehandle]'), bendHandle = target.closest('[data-bend]');
      if (endHandle) {
        e.preventDefault();
        drag = { kind: 'reconnect', id: endHandle.getAttribute('data-eid') ?? '', end: endHandle.getAttribute('data-ehandle') === 'from' ? 'from' : 'to', line: null, moved: 0, px: e.clientX, py: e.clientY };
        return;
      }
      if (bendHandle) {
        e.preventDefault();
        drag = { kind: 'bend', id: bendHandle.getAttribute('data-bend') ?? '', axis: bendHandle.getAttribute('data-axis') === 'x' ? 'x' : 'y', startFlow: flow, moved: false, px: e.clientX, py: e.clientY };
        return;
      }
      const nodeEl = target.closest('[data-id]');
      const edgeEl = target.closest('[data-edge]');
      if (handle) {
        e.preventDefault();
        drag = { kind: 'connect', from: idOf(handle.closest('[data-id]')), line: null, moved: 0, px: e.clientX, py: e.clientY };
        return;
      }
      if (nodeEl) {
        const id = idOf(nodeEl), node = flow.nodes.find(n => n.id === id);
        if (node) {
          e.preventDefault();
          if (e.shiftKey) {
            // Shift+click adds or removes one box from the picked group.
            const group = new Set(marked.size > 1 ? marked : selection?.kind === 'node' ? [selection.id] : []);
            if (group.has(id)) group.delete(id); else group.add(id);
            markGroup(group);
            drag = null;
            return;
          }
          const inGroup = marked.size > 1 && marked.has(id);
          if (!inGroup && (selection?.kind !== 'node' || selection.id !== id)) select({ kind: 'node', id });
          const p = toWorld(e.clientX, e.clientY);
          const group = inGroup ? [...marked] : [id];
          const starts = new Map(group.map(g => { const m = flow.nodes.find(n => n.id === g) as FlowNode; return [g, { x: m.x, y: m.y }] as const; }));
          drag = { kind: 'node', id, startFlow: flow, ox: node.x - p.x, oy: node.y - p.y, px: e.clientX, py: e.clientY, moved: false, x0: node.x, y0: node.y, target: null, frame: 0, group, starts };
          return;
        }
      }
      if (edgeEl) { e.preventDefault(); select({ kind: 'edge', id: (edgeEl as HTMLElement).dataset.edge ?? '' }); drag = null; return; }
    }
    if (editing && e.shiftKey) { e.preventDefault(); const p = toWorld(e.clientX, e.clientY); drag = { kind: 'marquee', x0: p.x, y0: p.y, rect: null, moved: 0 }; return; }
    drag = { kind: 'pan', moved: 0 };
  });
  stage.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()], dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && dist > 0) {
        const r = stage.getBoundingClientRect();
        zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, dist / pinch);
      }
      pinch = dist;
      return;
    }
    if (!drag) return;
    if (drag.kind === 'node') {
      if (!drag.moved && Math.hypot(now.x - drag.px, now.y - drag.py) < 3) return;
      if (!drag.moved) flow = cloneFlow(flow); // one copy per drag; startFlow stays untouched for undo
      drag.moved = true;
      const p = toWorld(now.x, now.y);
      drag.target = { x: p.x + drag.ox, y: p.y + drag.oy };
      scheduleDragFrame(drag);
    } else if (drag.kind === 'marquee') {
      if (!svg) return;
      const p = toWorld(now.x, now.y);
      drag.moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      if (!drag.rect) {
        drag.rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        drag.rect.setAttribute('fill', 'rgba(37,99,235,0.08)');
        drag.rect.setAttribute('stroke', '#2563eb');
        drag.rect.setAttribute('stroke-dasharray', '6 4');
        drag.rect.setAttribute('pointer-events', 'none');
        svg.appendChild(drag.rect);
      }
      drag.rect.setAttribute('x', String(Math.min(drag.x0, p.x))); drag.rect.setAttribute('y', String(Math.min(drag.y0, p.y)));
      drag.rect.setAttribute('width', String(Math.abs(p.x - drag.x0))); drag.rect.setAttribute('height', String(Math.abs(p.y - drag.y0)));
    } else if (drag.kind === 'connect') {
      const from = scene.nodes.find(n => n.id === (drag as { from: string }).from);
      if (!from || !svg) return;
      drag.moved = Math.hypot(now.x - drag.px, now.y - drag.py);
      if (drag.moved < 4) return;
      const p = toWorld(now.x, now.y);
      showPreview(drag, from, null, p);
    } else if (drag.kind === 'reconnect') {
      drag.moved = Math.hypot(now.x - drag.px, now.y - drag.py);
      if (drag.moved < 4) return;
      const ed = flow.edges.find(x => x.id === (drag as { id: string }).id);
      const fixedId = ed ? ((drag as { end: string }).end === 'to' ? ed.fromId : ed.toId) : '';
      const fixed = scene.nodes.find(n => n.id === fixedId);
      if (!ed || !fixed) return;
      const p = toWorld(now.x, now.y);
      if (drag.end === 'to') showPreview(drag, fixed, null, p, ed.label); else showPreview(drag, null, fixed, p, ed.label);
    } else if (drag.kind === 'bend') {
      if (!drag.moved && Math.hypot(now.x - drag.px, now.y - drag.py) < 3) return;
      if (!drag.moved) flow = cloneFlow(flow); // one copy per drag; startFlow stays untouched for undo
      drag.moved = true;
      const p = toWorld(now.x, now.y), ed = flow.edges.find(x => x.id === (drag as { id: string }).id);
      if (ed) { ed.bend = Math.round(drag.axis === 'y' ? p.y : p.x); redraw(); }
    } else {
      drag.moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      view.x -= (now.x - prev.x) / view.scale;
      view.y -= (now.y - prev.y) / view.scale;
      apply();
    }
  });
  const finish = (e: PointerEvent, cancelled: boolean) => {
    pointers.delete(e.pointerId);
    pinch = 0;
    const d = drag;
    if (pointers.size) return;
    drag = null;
    if (!d) return;
    if (d.kind === 'node') {
      if (d.moved) {
        if (d.frame) { cancelAnimationFrame(d.frame); d.frame = 0; }
        if (cancelled) { flow = d.startFlow; redraw(); return; }
        applyDrag(d);
        redraw();
        history.record(d.startFlow);
        updateNote();
        persist();
      }
    } else if (d.kind === 'marquee') {
      d.rect?.remove();
      if (cancelled) return;
      const p = toWorld(e.clientX, e.clientY);
      const x1 = Math.min(d.x0, p.x), x2 = Math.max(d.x0, p.x), y1 = Math.min(d.y0, p.y), y2 = Math.max(d.y0, p.y);
      markGroup(scene.nodes.filter(n => n.cx >= x1 && n.cx <= x2 && n.cy >= y1 && n.cy <= y2).map(n => n.id));
    } else if (d.kind === 'bend') {
      if (!d.moved) return;
      if (cancelled) { flow = d.startFlow; redraw(); return; }
      history.record(d.startFlow);
      updateNote();
      persist();
    } else if (d.kind === 'reconnect') {
      d.line?.remove();
      if (cancelled || d.moved < 4) return;
      const to = idOf(document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]') ?? null);
      if (to) commit(reconnectEdge(flow, d.id, d.end, to));
    } else if (d.kind === 'connect') {
      d.line?.remove();
      if (cancelled) return;
      if (d.moved < 4) { plusClick(d.from); return; }
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]');
      const to = idOf(over ?? null);
      if (to && to !== d.from) commit(connect(flow, d.from, to));
      else if (!to) { const p = toWorld(e.clientX, e.clientY); addLinked('step', d.from, p); }
    } else if (editing && !cancelled && d.moved < 4 && selection) {
      select(null, false);
    }
  };
  stage.addEventListener('dblclick', e => {
    // A press redraws the SVG, so the event target can be the old, detached element: hit-test the point instead.
    const hit = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element);
    const id = hit.closest('[data-bend]')?.getAttribute('data-bend');
    if (editing && id) { e.preventDefault(); commit(setEdgeBend(flow, id, null)); return; }
    const nodeId = hit.closest('[data-id]')?.getAttribute('data-id');
    if (editing && nodeId) { e.preventDefault(); openInline(nodeId); }
  });
  stage.addEventListener('pointerup', e => finish(e, false));
  stage.addEventListener('pointercancel', e => finish(e, true));
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    // Proportional to how far the wheel turned, so a trackpad's many tiny events zoom gently.
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
    zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-100, Math.min(100, dy)) * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });

  stage.addEventListener('keydown', e => {
    if (editing && marked.size > 1) {
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); commit(deleteNodes(flow, marked)); stage.focus(); return; }
      if (arrows[e.key]) {
        e.preventDefault();
        const step = e.shiftKey ? 50 : 10;
        commit(moveNodes(flow, marked, arrows[e.key][0] * step, arrows[e.key][1] * step));
        return;
      }
    }
    const target = e.target as Element;
    const nodeEl = target.closest('[data-id]'), edgeEl = target.closest('[data-edge]');
    if (editing && (nodeEl || edgeEl)) {
      if (nodeEl) {
        const id = idOf(nodeEl);
        const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (arrows[e.key]) {
          const node = flow.nodes.find(n => n.id === id);
          if (node) {
            const step = e.shiftKey ? 50 : 10;
            e.preventDefault();
            history.record(flow);
            const r = moveNode(flow, id, node.x + arrows[e.key][0] * step, node.y + arrows[e.key][1] * step);
            if (r.ok) { flow = r.flow; redraw(); persist(); }
          }
          return;
        }
        if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); openInline(id); return; }
        if (e.key === ' ') {
          e.preventDefault();
          if (selection?.kind !== 'node' || selection.id !== id) select({ kind: 'node', id });
          (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); commit(deleteNode(flow, id)); stage.focus(); return; }
      } else if (edgeEl) {
        const id = (edgeEl as HTMLElement).dataset.edge ?? '';
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select({ kind: 'edge', id }); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); commit(deleteEdge(flow, id)); stage.focus(); return; }
        const nudge: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const se = scene.edges.find(x => x.id === id);
        if (nudge[e.key] && se?.bendAxis && se.bendAt) {
          e.preventDefault();
          const step = e.shiftKey ? 50 : 10, [dx, dy] = nudge[e.key];
          commit(setEdgeBend(flow, id, se.bendAxis === 'y' ? se.bendAt[1] + dy * step : se.bendAt[0] + dx * step));
          return;
        }
      }
      return;
    }
    const step = 40 / view.scale;
    if (e.key === 'ArrowLeft') view.x -= step; else if (e.key === 'ArrowRight') view.x += step;
    else if (e.key === 'ArrowUp') view.y -= step; else if (e.key === 'ArrowDown') view.y += step;
    else if (e.key === '+' || e.key === '=') zoomAt(size().w / 2, size().h / 2, 1.2);
    else if (e.key === '-') zoomAt(size().w / 2, size().h / 2, 1 / 1.2);
    else return;
    e.preventDefault();
    apply();
  });
  panel.addEventListener('keydown', e => {
    if (!editing) return;
    const t = e.target as HTMLElement;
    const mod = e.ctrlKey || e.metaKey;
    if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); markGroup(flow.nodes.map(n => n.id)); return; }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelected(); return; }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteCopied(); return; }
    // Tab / Shift+Tab only while the selected box itself has focus, so Tab still moves between boxes otherwise.
    if (e.key === 'Tab' && !mod && !e.altKey && selection?.kind === 'node' && idOf(t.closest('[data-id]')) === selection.id) {
      e.preventDefault();
      addLinked(e.shiftKey ? 'product' : 'step');
      return;
    }
    if (!mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); arrange(); return; }
    if (!mod && (e.key === '[' || e.key === ']')) { e.preventDefault(); resizeSelected(e.key === ']' ? 1 : -1); return; }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });

  fit.onclick = fitView;
  zin.onclick = () => zoomAt(size().w / 2, size().h / 2, 1.25);
  zout.onclick = () => zoomAt(size().w / 2, size().h / 2, 1 / 1.25);
  png.onclick = () => { exportPng(scene, input.code).catch(() => input.toast(text.exportFailed)); };
  pdf.onclick = () => { try { exportPdf(scene, input.code); } catch { input.toast(text.exportFailed); } };

  let unsubscribe = () => {};
  if (editing && input.editable) {
    unsubscribe = input.editable.subscribeStatus((m, failed) => {
      status.textContent = m;
      status.classList.toggle('bad', !!failed);
    });
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || embedded) return;
    const t = e.target as HTMLElement | null;
    // In a text box, Escape cancels the edit instead of closing the panel.
    if (t && panel.contains(t) && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    e.stopPropagation();
    closeFlowView();
  };
  if (!embedded) {
    document.addEventListener('keydown', onKey, true);
    shade.addEventListener('click', e => { if (e.target === shade) closeFlowView(); });
    close.onclick = closeFlowView;
  }
  shade.replaceChildren(panel);
  if (!embedded) document.body.appendChild(shade);
  const ro = new ResizeObserver(() => apply());
  ro.observe(stage);
  current = { embedded, shade, restore: document.activeElement as HTMLElement | null, onKey, onClose: input.onClose, dispose: () => { ro.disconnect(); unsubscribe(); } };
  if (!blankNow() || editing) redraw();
  renderSide();
  updateNote();
  fitView();
  if (!embedded) close.focus();
}
