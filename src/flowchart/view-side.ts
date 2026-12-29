import { taNames } from '../ui/field';
import { btnNames } from '../ui/button';
import type { FlowActions } from './view-actions.js';
import type { FlowNode } from './layout.js';
import {
  connect,
  deleteEdge,
  deleteNode,
  setEdgeBend,
  EDIT_LIMITS,
  setText,
  swapLabel,
  type TextField,
} from './model.js';
import { h, button } from './view-dom.js';
import type { FlowCore } from './view-core.js';

// The side panel: fields and buttons of the picked box or arrow.

export function createSidePanel(core: FlowCore, actions: FlowActions) {
  const { tx, editing, s, side, msg, history } = core;
  const redraw: FlowCore['redraw'] = (...args) => core.redraw(...args);
  const updateNote: FlowCore['updateNote'] = (...args) => core.updateNote(...args);
  const persist: FlowCore['persist'] = (...args) => core.persist(...args);
  const { commit, select, nameOf, describe, labelOf, resizeTextSelected, resizeSelected } = actions;

  function field(node: FlowNode, key: TextField, label: string, rows: number): HTMLElement {
    const wrap = h('label', 'flow-field');
    wrap.append(h('span', '', label));
    const area = h('textarea', taNames());
    area.rows = rows;
    area.maxLength = EDIT_LIMITS.text;
    area.value = node[key];
    area.dataset.field = key;
    area.addEventListener('input', () => {
      if (!s.textDirty) {
        history.record(s.flow);
        s.textDirty = true;
      }
      const r = setText(s.flow, node.id, key, area.value);
      if (r.ok) {
        s.flow = r.flow;
        redraw();
        updateNote();
        persist();
      }
    });
    area.addEventListener('change', () => {
      s.textDirty = false;
    });
    area.addEventListener('blur', () => {
      s.textDirty = false;
    });
    area.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (s.textDirty) {
        const prev = history.undo(s.flow);
        s.textDirty = false;
        if (prev) {
          s.flow = prev;
          redraw();
          updateNote();
          persist();
        }
      }
      select(s.selection, true);
      renderSide();
    });
    wrap.append(area);
    return wrap;
  }

  function renderSide(): void {
    if (!editing) return;
    side.replaceChildren();
    side.append(msg);
    if (!s.selection) {
      side.append(h('p', 'flow-hint', tx.selectHint));
      return;
    }
    if (s.selection.kind === 'edge') {
      const e = s.flow.edges.find((x) => x.id === s.selection!.id);
      const a = e && s.flow.nodes.find((n) => n.id === e.fromId),
        b = e && s.flow.nodes.find((n) => n.id === e.toId);
      if (!e || !a || !b) return;
      side.append(
        h('h3', '', `${nameOf(a)} → ${nameOf(b)}${labelOf(e) ? ` (${labelOf(e)})` : ''}`),
      );
      if (e.label) {
        const swap = button(tx.swap);
        swap.onclick = () => commit(swapLabel(s.flow, e.id));
        side.append(swap);
      }
      if (e.bend !== undefined) {
        const r = button(tx.resetRoute);
        r.onclick = () => commit(setEdgeBend(s.flow, e.id, null));
        side.append(r);
      }
      const d = button(tx.deleteEdge, btnNames(['sm'], 'danger'));
      d.onclick = () => commit(deleteEdge(s.flow, e.id));
      side.append(d);
      side.append(h('p', 'flow-hint', tx.routeHint));
      return;
    }
    const node = s.flow.nodes.find((n) => n.id === s.selection!.id);
    if (!node) return;
    side.append(h('h3', '', nameOf(node)), field(node, 'title', tx.nodeTitle, 2));
    const sz = h('div', 'flow-field flow-size');
    sz.append(h('span', '', tx.size));
    const smaller = button('−', btnNames(['sm'])),
      larger = button('+', btnNames(['sm']));
    smaller.setAttribute('aria-label', tx.smaller);
    larger.setAttribute('aria-label', tx.larger);
    smaller.onclick = () => resizeSelected(-1);
    larger.onclick = () => resizeSelected(1);
    sz.append(smaller, larger);
    side.append(sz);
    const ts = h('div', 'flow-field flow-size');
    ts.append(h('span', '', tx.textSize));
    const tSmaller = button('A−', btnNames(['sm'])),
      tLarger = button('A+', btnNames(['sm']));
    tSmaller.setAttribute('aria-label', tx.textSmaller);
    tLarger.setAttribute('aria-label', tx.textLarger);
    tSmaller.onclick = () => resizeTextSelected(-1);
    tLarger.onclick = () => resizeTextSelected(1);
    ts.append(tSmaller, tLarger);
    side.append(ts);
    if (node.type === 'step')
      side.append(field(node, 'params', tx.params, 2), field(node, 'equip', tx.equip, 2));
    if (node.type !== 'product') {
      const box = h('div', 'flow-field');
      box.append(h('span', '', tx.connectTo));
      const pick = h('select', 'flow-pick');
      const none = h('option', '', tx.connectNone);
      none.value = '';
      pick.append(none);
      for (const o of s.flow.nodes)
        if (o.id !== node.id) {
          const op = h('option', '', describe(o));
          op.value = o.id;
          pick.append(op);
        }
      pick.onchange = () => {
        const to = pick.value;
        if (to) commit(connect(s.flow, node.id, to));
      };
      box.append(pick);
      side.append(box);
    }
    const out = s.flow.edges.filter((e) => e.fromId === node.id);
    if (node.type !== 'product') {
      side.append(h('h4', '', tx.outgoing));
      if (!out.length) side.append(h('p', 'flow-hint', tx.noExits));
      for (const e of out) {
        const to = s.flow.nodes.find((n) => n.id === e.toId);
        if (!to) continue;
        const row = h('div', 'flow-exit');
        row.append(h('span', '', `→ ${describe(to)}${labelOf(e) ? ` (${labelOf(e)})` : ''}`));
        if (e.label) {
          const swap = button(tx.swap);
          swap.onclick = () => commit(swapLabel(s.flow, e.id));
          row.append(swap);
        }
        const d = button('×', btnNames(['sm'], 'danger'));
        d.setAttribute('aria-label', tx.deleteEdge);
        d.onclick = () => commit(deleteEdge(s.flow, e.id));
        row.append(d);
        side.append(row);
      }
    }
    const del = button(tx.deleteNode, btnNames(['sm'], 'danger'));
    del.onclick = () => commit(deleteNode(s.flow, node.id));
    side.append(del);
    side.append(h('h4', '', tx.shortcutsTitle));
    const keys = h('dl', 'flow-keys');
    for (const [key, what] of tx.shortcuts) keys.append(h('dt', '', ''), h('dd', '', what));
    // Each key is its own chip; "Cmd/Ctrl+Z" stays one chip, alternatives are split at " / ".
    keys.querySelectorAll('dt').forEach((dt, i) => {
      for (const part of tx.shortcuts[i][0].split(' / ')) dt.append(h('kbd', '', part));
    });
    side.append(keys);
  }
  return { renderSide };
}
