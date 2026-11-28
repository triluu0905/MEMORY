import { buildScene, flowIsEmpty, flowReadable, type Flow, type FlowEdge, type FlowNode, type Labels, type NodeType, type Scene } from './layout.js';
import { exportPdf, exportPng } from './export.js';
import { renderScene, FONT } from './render.js';
import { addNode, cloneFlow, connect, deleteEdge, deleteNode, emptyFlow, EDIT_LIMITS, History, moveNode, resizeNode, setText, swapLabel, widthOfNode, widthRange, type ModelError, type Result, type TextField } from './model.js';

// Flowchart panel. View: pan by dragging, zoom by wheel or pinch, "Fit" button (tier B).
// Edit: add, move, connect, edit text, undo and redo (tier C). Editing is off on phones and for viewers.

export interface EditText {
  addStep: string; addDecision: string; addProduct: string; undo: string; redo: string;
  emptyHint: string; selectHint: string; nodeTitle: string; params: string; equip: string;
  connectTo: string; connectNone: string; size: string; smaller: string; larger: string; shortcuts: string; outgoing: string; noExits: string;
  deleteNode: string; deleteEdge: string; swap: string; side: string;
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
}

const MIN_SCALE = 0.1, MAX_SCALE = 3, MAX_FIT = 1.5;
const measureCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null = null;
function measure(text: string): number {
  const hit = measureCache.get(text);
  if (hit !== undefined) return hit;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  let width = text.length * 7.5;
  if (measureCtx) { measureCtx.font = `14px ${FONT}`; width = measureCtx.measureText(text).width; }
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

let current: { shade: HTMLElement; restore: HTMLElement | null; onKey: (e: KeyboardEvent) => void; onClose?: () => void; dispose: () => void } | null = null;

export function closeFlowView(): void {
  if (!current) return;
  const c = current;
  current = null;
  document.removeEventListener('keydown', c.onKey, true);
  c.dispose();
  c.shade.remove();
  c.restore?.focus();
  c.onClose?.();
}

type Selection = { kind: 'node' | 'edge'; id: string } | null;

export function openFlowView(input: ViewInput): void {
  closeFlowView();
  const { text } = input;
  const tx = text.edit;
  const shade = h('div', 'flow-shade on');
  const panel = h('section', 'flow-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `${text.title} ${input.code}`);

  const head = h('div', 'flow-head');
  const titles = h('div', '');
  titles.append(h('small', '', text.title), h('h2', '', `${text.sample} ${input.code}`));
  const close = h('button', 'history-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', text.close);
  head.append(titles, close);

  const readable = input.flow == null || flowReadable(input.flow);
  const editing = !!input.editable && readable && !input.narrow;
  let flow: Flow = flowReadable(input.flow) ? cloneFlow(input.flow) : emptyFlow();
  const history = new History();
  let selection: Selection = null;
  let scene: Scene = buildScene(flow, text.labels, measure);
  const blankNow = () => !readable || flowIsEmpty(flow);

  const tools = h('div', 'flow-tools');
  const button = (label: string, cls = 'btn sm') => { const b = h('button', cls, label); b.type = 'button'; return b; };
  const fit = button(text.fit), zin = button('+'), zout = button('−'), png = button(text.png), pdf = button(text.pdf);
  zin.setAttribute('aria-label', text.zoomIn);
  zout.setAttribute('aria-label', text.zoomOut);
  const addButtons: Record<NodeType, HTMLButtonElement> = { step: button(tx.addStep), decision: button(tx.addDecision), product: button(tx.addProduct) };
  const undoBtn = button(tx.undo), redoBtn = button(tx.redo);
  const status = h('span', 'flow-status');
  status.setAttribute('role', 'status');
  if (editing) tools.append(addButtons.step, addButtons.decision, addButtons.product, undoBtn, redoBtn);
  tools.append(fit, zout, zin, png, pdf);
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
  panel.append(head, tools, note, body);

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
      selectedNode: selection?.kind === 'node' ? selection.id : null,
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
    say('');
    redraw();
    renderSide();
    updateNote();
    persist();
    return true;
  }
  function select(next: Selection, focus = true): void {
    selection = next;
    redraw();
    renderSide();
    if (focus && next) {
      const sel = next.kind === 'node' ? `[data-id="${CSS.escape(next.id)}"]` : `[data-edge="${CSS.escape(next.id)}"]`;
      (svg?.querySelector(sel) as SVGElement | null)?.focus({ preventScroll: true });
    }
  }
  const typeName = (n: FlowNode) => ({ step: text.labels.step, decision: text.labels.decision, product: text.labels.product })[n.type];
  const nameOf = (n: FlowNode) => `${typeName(n)} ${flow.nodes.indexOf(n) + 1}`;
  const describe = (n: FlowNode) => nameOf(n) + (n.title ? `: ${n.title.replace(/\s+/g, ' ').slice(0, 40)}` : '');
  const labelOf = (e: FlowEdge) => (e.label === 'yes' ? text.labels.yes : e.label === 'no' ? text.labels.no : '');

  let textDirty = false;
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
      const d = button(tx.deleteEdge, 'btn sm danger'); d.onclick = () => commit(deleteEdge(flow, e.id)); side.append(d);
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
  /** Cmd/Ctrl+R: a new box below the selected one, already joined to it by an arrow. One undo step. */
  function addLinked(type: NodeType): void {
    if (selection?.kind !== 'node') return;
    const from = flow.nodes.find(n => n.id === selection!.id);
    const drawn = scene.nodes.find(n => n.id === selection!.id);
    if (!from || !drawn) return;
    const newH = type === 'step' ? 48 : 100;
    const y = Math.round(from.y + drawn.h / 2 + newH / 2 + 70);
    let x = from.x;
    for (let i = 0; i < 40 && flow.nodes.some(n => Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 40); i++) x += widthRange(type).def + 40;
    const added = addNode(flow, type, x, y);
    if (!added.ok || !added.id) { commit(added); return; }
    const joined = connect(added.flow, from.id, added.id);
    if (!joined.ok) { commit(joined); return; }
    if (!commit({ ok: true, flow: joined.flow })) return;
    select({ kind: 'node', id: added.id }, false);
    (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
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
    addButtons.decision.onclick = () => addAtCenter('decision');
    addButtons.product.onclick = () => addAtCenter('product');
    undoBtn.onclick = undo;
    redoBtn.onclick = redo;
  }

  // ---- pointer: pan, drag a node, connect ----------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  type Drag =
    | { kind: 'node'; id: string; startFlow: Flow; ox: number; oy: number; px: number; py: number; moved: boolean; x0: number; y0: number; target: { x: number; y: number } | null; frame: number }
    | { kind: 'connect'; from: string; line: SVGLineElement | null }
    | { kind: 'pan'; moved: number };
  let drag: Drag | null = null;
  type NodeDrag = Extract<Drag, { kind: 'node' }>;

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
        else { el.setAttribute('x1', String(e.x1)); el.setAttribute('y1', String(e.y1)); el.setAttribute('x2', String(e.x2)); el.setAttribute('y2', String(e.y2)); }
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
      const nodeEl = target.closest('[data-id]');
      const edgeEl = target.closest('[data-edge]');
      if (handle) {
        e.preventDefault();
        drag = { kind: 'connect', from: idOf(handle.closest('[data-id]')), line: null };
        return;
      }
      if (nodeEl) {
        const id = idOf(nodeEl), node = flow.nodes.find(n => n.id === id);
        if (node) {
          e.preventDefault();
          if (selection?.kind !== 'node' || selection.id !== id) select({ kind: 'node', id });
          const p = toWorld(e.clientX, e.clientY);
          drag = { kind: 'node', id, startFlow: flow, ox: node.x - p.x, oy: node.y - p.y, px: e.clientX, py: e.clientY, moved: false, x0: node.x, y0: node.y, target: null, frame: 0 };
          return;
        }
      }
      if (edgeEl) { e.preventDefault(); select({ kind: 'edge', id: (edgeEl as HTMLElement).dataset.edge ?? '' }); drag = null; return; }
    }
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
    } else if (drag.kind === 'connect') {
      const from = scene.nodes.find(n => n.id === (drag as { from: string }).from);
      if (!from || !svg) return;
      const p = toWorld(now.x, now.y);
      if (!drag.line) {
        drag.line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        drag.line.setAttribute('stroke', '#2563eb');
        drag.line.setAttribute('stroke-width', '2');
        drag.line.setAttribute('stroke-dasharray', '6 4');
        drag.line.setAttribute('pointer-events', 'none');
        svg.appendChild(drag.line);
      }
      drag.line.setAttribute('x1', String(from.cx)); drag.line.setAttribute('y1', String(from.cy));
      drag.line.setAttribute('x2', String(p.x)); drag.line.setAttribute('y2', String(p.y));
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
    } else if (d.kind === 'connect') {
      d.line?.remove();
      if (cancelled) return;
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]');
      const to = idOf(over ?? null);
      if (to && to !== d.from) commit(connect(flow, d.from, to));
    } else if (editing && !cancelled && d.moved < 4 && selection) {
      select(null, false);
    }
  };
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
        if (e.key === 'Enter' || e.key === ' ') {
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
    if (mod && e.key.toLowerCase() === 'r' && !e.altKey) {
      e.preventDefault();
      if (selection?.kind === 'node') addLinked(e.shiftKey ? 'decision' : 'step');
      return;
    }
    if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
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
    if (e.key !== 'Escape') return;
    const t = e.target as HTMLElement | null;
    // In a text box, Escape cancels the edit instead of closing the panel.
    if (t && panel.contains(t) && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    e.stopPropagation();
    closeFlowView();
  };
  document.addEventListener('keydown', onKey, true);
  shade.addEventListener('click', e => { if (e.target === shade) closeFlowView(); });
  close.onclick = closeFlowView;
  shade.appendChild(panel);
  document.body.appendChild(shade);
  const ro = new ResizeObserver(() => apply());
  ro.observe(stage);
  current = { shade, restore: document.activeElement as HTMLElement | null, onKey, onClose: input.onClose, dispose: () => { ro.disconnect(); unsubscribe(); } };
  if (!blankNow() || editing) redraw();
  renderSide();
  updateNote();
  fitView();
  close.focus();
}
