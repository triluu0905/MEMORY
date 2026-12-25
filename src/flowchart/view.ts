import { buildScene, flowIsEmpty, flowReadable, type Flow } from './layout.js';
import { exportPdf, exportPng } from './export.js';
import { renderScene } from './render.js';
import { cloneFlow, emptyFlow, History } from './model.js';
import { measure, h, icon_, button, type IconName } from './view-dom.js';
import type { ViewInput } from './view-types.js';
import type { FlowCore, ViewState } from './view-core.js';
import { createActions } from './view-actions.js';
import { createInlineEditor } from './view-inline.js';
import { bindKeys } from './view-keys.js';
import { bindPointer } from './view-pointer.js';
import { createSidePanel } from './view-side.js';

// Flowchart panel. View: pan by dragging, zoom by wheel or pinch, "Fit" button (tier B).
// Edit: add, move, connect, edit text, undo and redo (tier C). Editing is off on phones and for viewers.

export type { Editable, EditText, ViewInput, ViewText } from './view-types.js';

const MIN_SCALE = 0.1,
  MAX_SCALE = 3,
  MAX_FIT = 1.5;
/** Fit leaves 20% of room, so the chart sits smaller in the frame. */
const FIT_SHRINK = 0.8;

let current: {
  embedded?: boolean;
  shade: HTMLElement;
  restore: HTMLElement | null;
  onKey: (e: KeyboardEvent) => void;
  onClose?: () => void;
  dispose: () => void;
} | null = null;

export function closeFlowView(): void {
  if (!current) return;
  const c = current;
  current = null;
  document.removeEventListener('keydown', c.onKey, true);
  c.dispose();
  if (c.embedded) c.shade.replaceChildren();
  else c.shade.remove();
  c.restore?.focus();
  c.onClose?.();
}

function dropRemovedTypes(flow: unknown): unknown {
  const f = flow as { nodes?: unknown } | null;
  if (!f || !Array.isArray(f.nodes)) return flow;
  return {
    ...f,
    nodes: f.nodes.map((n) =>
      n && (n as { type?: unknown }).type === 'separation' ? { ...n, type: 'step' } : n,
    ),
  };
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
  const history = new History();
  const initial: Flow = flowReadable(stored) ? cloneFlow(stored) : emptyFlow();
  const s: ViewState = {
    flow: initial,
    selection: null,
    marked: new Set<string>(),
    scene: buildScene(initial, text.labels, measure),
    svg: null,
    view: { x: 0, y: 0, scale: 1 },
    textDirty: false,
    inline: null,
  };
  const blankNow = () => !readable || flowIsEmpty(s.flow);

  const tools = h('div', 'flow-tools');
  const iconBtn = (icon: IconName, label: string) => {
    const b = button('', 'btn sm icon');
    b.append(icon_(icon));
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  };
  const textBtn = (shown: string, label: string) => {
    const b = button(shown);
    b.setAttribute('aria-label', label);
    b.title = label;
    return b;
  };
  const sep = () => {
    const s = h('span', 'flow-sep');
    s.setAttribute('aria-hidden', 'true');
    return s;
  };
  const fit = iconBtn('fit', text.fit),
    zin = textBtn('+', text.zoomIn),
    zout = textBtn('\u2212', text.zoomOut);
  const png = textBtn('PNG', text.png),
    pdf = textBtn('PDF', text.pdf);
  const addButtons: Record<'start' | 'step' | 'product', HTMLButtonElement> = {
    start: iconBtn('start', tx.addStart),
    step: iconBtn('step', tx.addStep),
    product: iconBtn('product', tx.addProduct),
  };
  const undoBtn = iconBtn('undo', tx.undo),
    redoBtn = iconBtn('redo', tx.redo),
    layoutBtn = iconBtn('layout', tx.autoLayout),
    alignBtn = iconBtn('align', tx.alignColumn);
  const status = h('span', 'flow-status');
  status.setAttribute('role', 'status');
  if (editing)
    tools.append(
      addButtons.start,
      addButtons.step,
      addButtons.product,
      sep(),
      undoBtn,
      redoBtn,
      layoutBtn,
      alignBtn,
      sep(),
    );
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
  if (embedded) panel.append(tools, note, body);
  else panel.append(head, tools, note, body);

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
    if (!editing) {
      zin.disabled = blank;
      zout.disabled = blank;
    }
    undoBtn.disabled = !history.canUndo;
    redoBtn.disabled = !history.canRedo;
  };

  const size = () => ({ w: stage.clientWidth || 1, h: stage.clientHeight || 1 });
  const apply = () => {
    if (!s.svg) return;
    const { w, h: hh } = size();
    s.svg.setAttribute(
      'viewBox',
      `${s.view.x} ${s.view.y} ${w / s.view.scale} ${hh / s.view.scale}`,
    );
    core.placeInline();
  };
  const fitView = () => {
    const { w, h: hh } = size(),
      b = s.scene.bounds;
    if (!s.scene.nodes.length) {
      s.view = { scale: 1, x: -w / 2, y: -hh / 2 };
      apply();
      return;
    }
    const scale = Math.min(MAX_FIT, w / b.w, hh / b.h) * FIT_SHRINK;
    s.view = { scale, x: b.x + b.w / 2 - w / scale / 2, y: b.y + b.h / 2 - hh / scale / 2 };
    apply();
  };
  const zoomAt = (px: number, py: number, factor: number) => {
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, s.view.scale * factor));
    const wx = s.view.x + px / s.view.scale,
      wy = s.view.y + py / s.view.scale;
    s.view = { scale: next, x: wx - px / next, y: wy - py / next };
    apply();
  };
  const toWorld = (clientX: number, clientY: number) => {
    const r = stage.getBoundingClientRect();
    return {
      x: s.view.x + (clientX - r.left) / s.view.scale,
      y: s.view.y + (clientY - r.top) / s.view.scale,
    };
  };

  function redraw(): void {
    const active = document.activeElement as Element | null;
    let focusSel = '';
    if (s.svg && active && s.svg.contains(active)) {
      const a = active as SVGElement;
      if (a.dataset.id) focusSel = `[data-id="${CSS.escape(a.dataset.id)}"]`;
      else if (a.dataset.edge) focusSel = `[data-edge="${CSS.escape(a.dataset.edge)}"]`;
    }
    s.scene = buildScene(s.flow, text.labels, measure);
    const next = renderScene(s.scene, {
      interactive: editing,
      stepColor: input.stepColor,
      selectedNode: s.selection?.kind === 'node' ? s.selection.id : null,
      markedNodes: s.marked,
      selectedEdge: s.selection?.kind === 'edge' ? s.selection.id : null,
    });
    next.removeAttribute('width');
    next.removeAttribute('height');
    next.setAttribute('preserveAspectRatio', 'xMinYMin meet');
    next.setAttribute('class', 'flow-svg');
    if (s.svg) s.svg.replaceWith(next);
    else stage.appendChild(next);
    s.svg = next;
    apply();
    if (focusSel)
      (s.svg.querySelector(focusSel) as SVGElement | null)?.focus({ preventScroll: true });
  }

  const msg = h('p', 'flow-msg');
  msg.setAttribute('role', 'status');
  const persist = () => {
    input.editable?.onChange(s.flow.nodes.length ? s.flow : null);
  };

  const core: FlowCore = {
    input,
    text,
    tx,
    editing,
    s,
    stage,
    side,
    msg,
    panel,
    history,
    redraw,
    updateNote,
    persist,
    apply,
    fitView,
    size,
    toWorld,
    zoomAt,
    renderSide: () => {},
    placeInline: () => {},
  };
  const actions = createActions(core);
  const inline = createInlineEditor(core, actions);
  core.placeInline = inline.placeInline;
  core.renderSide = createSidePanel(core, actions).renderSide;
  const { addAtCenter, arrange, alignCol, undo, redo } = actions;

  if (editing) {
    addButtons.step.onclick = () => addAtCenter('step');
    addButtons.start.onclick = () => addAtCenter('start');
    addButtons.product.onclick = () => addAtCenter('product');
    layoutBtn.onclick = () => {
      arrange();
      stage.focus();
    };
    alignBtn.onclick = () => {
      alignCol();
      stage.focus();
    };
    undoBtn.onclick = undo;
    redoBtn.onclick = redo;
  }

  bindPointer(core, actions, inline.openInline);
  bindKeys(core, actions, inline.openInline);

  fit.onclick = fitView;
  zin.onclick = () => zoomAt(size().w / 2, size().h / 2, 1.25);
  zout.onclick = () => zoomAt(size().w / 2, size().h / 2, 1 / 1.25);
  png.onclick = () => {
    exportPng(s.scene, input.code).catch(() => input.toast(text.exportFailed));
  };
  pdf.onclick = () => {
    try {
      exportPdf(s.scene, input.code);
    } catch {
      input.toast(text.exportFailed);
    }
  };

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
    shade.addEventListener('click', (e) => {
      if (e.target === shade) closeFlowView();
    });
    close.onclick = closeFlowView;
  }
  shade.replaceChildren(panel);
  if (!embedded) document.body.appendChild(shade);
  const ro = new ResizeObserver(() => apply());
  ro.observe(stage);
  // The main flowchart view fills the page height from its top edge down. The small read-only preview keeps its own height.
  const fills = embedded && input.mount?.id !== 'flowMountRO';
  // Space taken by the sticky page header, so the chart can start right under it.
  const topGap = () =>
    (document.querySelector('header.top')?.getBoundingClientRect().bottom ?? 0) + 8;
  const fillHeight = () => {
    panel.style.height = `${Math.max(420, Math.round(window.innerHeight - topGap() - 12))}px`;
  };
  if (fills) {
    panel.classList.add('flow-fill');
    fillHeight();
    window.addEventListener('resize', fillHeight);
  }
  current = {
    embedded,
    shade,
    restore: document.activeElement as HTMLElement | null,
    onKey,
    onClose: input.onClose,
    dispose: () => {
      ro.disconnect();
      unsubscribe();
      if (fills) window.removeEventListener('resize', fillHeight);
    },
  };
  if (!blankNow() || editing) redraw();
  core.renderSide();
  updateNote();
  fitView();
  if (!embedded) close.focus();
}
