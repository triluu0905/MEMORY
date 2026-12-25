import type { FlowActions } from './view-actions.js';
import { EDIT_LIMITS, setText } from './model.js';
import { h } from './view-dom.js';
import type { FlowCore } from './view-core.js';

// Typing a title straight into the box.

export function createInlineEditor(core: FlowCore, actions: FlowActions) {
  const { tx, editing, s, stage, history } = core;
  const redraw: FlowCore['redraw'] = (...args) => core.redraw(...args);
  const renderSide: FlowCore['renderSide'] = (...args) => core.renderSide(...args);
  const updateNote: FlowCore['updateNote'] = (...args) => core.updateNote(...args);
  const persist: FlowCore['persist'] = (...args) => core.persist(...args);
  const { select } = actions;

  /** Put the editor exactly over its box, following zoom, pan and the box growing with its text. */
  function placeInline(): void {
    if (!s.inline) return;
    const n = s.scene.nodes.find((m) => m.id === s.inline!.id);
    if (!n) {
      closeInline(false);
      return;
    }
    const k = s.view.scale,
      a = s.inline.area,
      diamond = n.type !== 'step';
    const w = (diamond ? n.w / 2 : n.w - 12) * k,
      hgt = n.h * k;
    a.style.width = `${w}px`;
    a.style.height = `${hgt}px`;
    a.style.left = `${(n.cx - s.view.x) * k - w / 2}px`;
    a.style.top = `${(n.cy - n.h / 2 - s.view.y) * k}px`;
    a.style.fontSize = `${n.fs * k}px`;
    a.style.lineHeight = `${n.lh * k}px`;
    a.style.paddingTop = `${Math.max(0, (n.h - Math.max(1, n.lines.length) * n.lh) / 2) * k}px`;
  }
  function closeInline(keep: boolean): void {
    const cur = s.inline;
    if (!cur) return;
    s.inline = null;
    cur.area.remove();
    if (!keep && cur.dirty) {
      const prev = history.undo(s.flow);
      if (prev) {
        s.flow = prev;
        redraw();
        updateNote();
        persist();
      }
    }
    s.textDirty = false;
    renderSide();
    (s.svg?.querySelector(`[data-id="${CSS.escape(cur.id)}"]`) as SVGElement | null)?.focus({
      preventScroll: true,
    });
  }
  function openInline(id: string): void {
    const node = s.flow.nodes.find((n) => n.id === id);
    if (!editing || !node) return;
    closeInline(true);
    if (s.selection?.kind !== 'node' || s.selection.id !== id) select({ kind: 'node', id }, false);
    const area = h('textarea', 'flow-inline');
    area.maxLength = EDIT_LIMITS.text;
    area.value = node.title;
    area.setAttribute('aria-label', tx.nodeTitle);
    const state = { id, area, dirty: false };
    s.inline = state;
    area.addEventListener('input', () => {
      if (!state.dirty) {
        history.record(s.flow);
        state.dirty = true;
      }
      const r = setText(s.flow, id, 'title', area.value);
      if (r.ok) {
        s.flow = r.flow;
        redraw();
        updateNote();
        persist();
      }
      placeInline();
    });
    area.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        closeInline(false);
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        closeInline(true);
      }
    });
    area.addEventListener('pointerdown', (e) => e.stopPropagation());
    area.addEventListener('blur', () => {
      if (s.inline === state) closeInline(true);
    });
    stage.append(area);
    placeInline();
    area.focus();
    area.select();
  }
  return { placeInline, openInline };
}
