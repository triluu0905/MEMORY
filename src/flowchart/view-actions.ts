import type { FlowEdge, FlowNode, NodeType } from './layout.js';
import {
  addNode,
  alignColumn,
  autoLayout,
  connect,
  copyNodes,
  pasteSnippet,
  resizeNode,
  resizeText,
  widthOfNode,
  widthRange,
  type ModelError,
  type Result,
  type Snippet,
} from './model.js';
import type { FlowCore, Selection } from './view-core.js';

// Changes the user makes to the chart: apply, select, add, arrange, copy, undo.

/** Copied boxes. Lives outside the view so a copy can be pasted into another sample's flowchart. */
let clipboard: { snippet: Snippet; pastes: number } | null = null;

export type FlowActions = ReturnType<typeof createActions>;

export function createActions(core: FlowCore) {
  const { text, tx, s, stage, side, msg, history } = core;
  const redraw: FlowCore['redraw'] = (...args) => core.redraw(...args);
  const renderSide: FlowCore['renderSide'] = (...args) => core.renderSide(...args);
  const updateNote: FlowCore['updateNote'] = (...args) => core.updateNote(...args);
  const persist: FlowCore['persist'] = (...args) => core.persist(...args);
  const fitView: FlowCore['fitView'] = (...args) => core.fitView(...args);
  const size: FlowCore['size'] = (...args) => core.size(...args);

  const say = (m: string) => {
    msg.textContent = m;
  };
  /** Apply a model result. `record` keeps the old flow for undo. */
  function commit(r: Result, record = true): boolean {
    if (!r.ok) {
      say(tx.errors[(r as { error: ModelError }).error]);
      return false;
    }
    if (record) history.record(s.flow);
    s.flow = r.flow;
    if (s.selection?.kind === 'node' && !s.flow.nodes.some((n) => n.id === s.selection!.id))
      s.selection = null;
    if (s.selection?.kind === 'edge' && !s.flow.edges.some((e) => e.id === s.selection!.id))
      s.selection = null;
    for (const id of [...s.marked]) if (!s.flow.nodes.some((n) => n.id === id)) s.marked.delete(id);
    if (s.marked.size < 2) s.marked.clear();
    say('');
    redraw();
    renderSide();
    updateNote();
    persist();
    return true;
  }
  function select(next: Selection, focus = true): void {
    s.selection = next;
    s.marked = new Set();
    redraw();
    renderSide();
    if (focus && next) {
      const sel =
        next.kind === 'node'
          ? `[data-id="${CSS.escape(next.id)}"]`
          : `[data-edge="${CSS.escape(next.id)}"]`;
      (s.svg?.querySelector(sel) as SVGElement | null)?.focus({ preventScroll: true });
    }
  }
  const typeName = (n: FlowNode) =>
    ({
      step: text.labels.step,
      decision: text.labels.decision,
      product: text.labels.product,
      start: text.labels.start,
    })[n.type];
  const nameOf = (n: FlowNode) => `${typeName(n)} ${s.flow.nodes.indexOf(n) + 1}`;
  const describe = (n: FlowNode) =>
    nameOf(n) + (n.title ? `: ${n.title.replace(/\s+/g, ' ').slice(0, 40)}` : '');
  const labelOf = (e: FlowEdge) =>
    e.label === 'yes' ? text.labels.yes : e.label === 'no' ? text.labels.no : '';

  /** Text size of the selected box, or of every picked box when several are picked. One undo step. */
  function resizeTextSelected(direction: 1 | -1): void {
    const ids =
      s.marked.size > 1 ? [...s.marked] : s.selection?.kind === 'node' ? [s.selection.id] : [];
    if (ids.length) commit(resizeText(s.flow, ids, direction));
  }
  function resizeSelected(direction: 1 | -1): void {
    if (s.selection?.kind !== 'node') return;
    const before = s.flow.nodes.find((n) => n.id === s.selection!.id);
    const r = resizeNode(s.flow, s.selection.id, direction);
    if (
      !before ||
      !r.ok ||
      widthOfNode(r.flow.nodes.find((n) => n.id === before.id) as FlowNode) === widthOfNode(before)
    )
      return;
    commit(r);
  }
  /** Tab / Shift+Tab or the plus dot: a new box joined to the selected one by an arrow. One undo step.
   *  Without `at` the box goes below; with `at` it goes where the plus dot was dropped. */
  function addLinked(type: NodeType, fromId?: string, at?: { x: number; y: number }): void {
    const id = fromId ?? (s.selection?.kind === 'node' ? s.selection.id : '');
    const from = s.flow.nodes.find((n) => n.id === id);
    const drawn = s.scene.nodes.find((n) => n.id === id);
    if (!from || !drawn) return;
    const newH = type === 'step' ? 48 : 100;
    const y = at ? Math.round(at.y) : Math.round(from.y + drawn.h / 2 + newH / 2 + 70);
    let x = at ? Math.round(at.x) : from.x;
    for (
      let i = 0;
      i < 40 && s.flow.nodes.some((n) => Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 40);
      i++
    )
      x += widthRange(type).def + 40;
    const added = addNode(s.flow, type, x, y);
    if (!added.ok || !added.id) {
      commit(added);
      return;
    }
    const joined = connect(added.flow, from.id, added.id);
    if (!joined.ok) {
      commit(joined);
      return;
    }
    if (!commit({ ok: true, flow: joined.flow })) return;
    select({ kind: 'node', id: added.id }, false);
    (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
  }
  /** Click on the plus dot. 1) a box below is already joined: select it. 2) a loose box sits right below: join to it.
   *  3) nothing below: create a step and join. Below = under the box, overlapping its width, within PLUS_REACH px. */
  const PLUS_REACH = 200;
  function plusClick(fromId: string): void {
    const a = s.scene.nodes.find((n) => n.id === fromId);
    if (!a) return;
    const below = s.scene.nodes
      .filter(
        (n) =>
          n.id !== fromId &&
          n.cy - n.h / 2 >= a.cy + a.h / 2 - 1 &&
          n.cy - n.h / 2 - (a.cy + a.h / 2) <= PLUS_REACH &&
          Math.abs(n.cx - a.cx) < (n.w + a.w) / 2,
      )
      .sort((p, q) => p.cy - q.cy);
    const linked = below.find((n) =>
      s.flow.edges.some((e) => e.fromId === fromId && e.toId === n.id),
    );
    if (linked) {
      select({ kind: 'node', id: linked.id });
      return;
    }
    const loose = below[0];
    if (loose) {
      if (commit(connect(s.flow, fromId, loose.id))) select({ kind: 'node', id: loose.id }, false);
      return;
    }
    addLinked('step', fromId);
  }
  /** L or the toolbar button: arrange the picked boxes, or every box when none are picked. One undo step. */
  function arrange(): void {
    const group = s.marked.size > 1 ? [...s.marked] : undefined;
    const r = autoLayout(s.flow, group, (id) => s.scene.nodes.find((n) => n.id === id)?.h ?? 60);
    if (!r.ok) return;
    const moved = r.flow.nodes.some(
      (n, i) => n.x !== s.flow.nodes[i].x || n.y !== s.flow.nodes[i].y,
    );
    if (!moved) return;
    if (commit(r) && !group) fitView();
  }
  /** C or the toolbar button: put the picked boxes in one column, or straighten every single-exit chain. One undo step. */
  function alignCol(): void {
    const r = alignColumn(s.flow, s.marked.size > 1 ? [...s.marked] : undefined);
    if (r.ok) commit(r);
  }
  /** Pick several boxes together. One box falls back to a normal selection. */
  function markGroup(ids: Iterable<string>): void {
    const set = new Set([...ids].filter((id) => s.flow.nodes.some((n) => n.id === id)));
    if (set.size < 2) {
      select(set.size ? { kind: 'node', id: [...set][0] } : null, false);
      return;
    }
    s.selection = null;
    s.marked = set;
    redraw();
    renderSide();
    say(tx.groupSelected.replace('{n}', String(set.size)));
    stage.focus();
  }
  /** Cmd/Ctrl+C: the picked boxes (or the single selected box) and the arrows between them. */
  function copySelected(): void {
    const ids =
      s.marked.size > 1 ? [...s.marked] : s.selection?.kind === 'node' ? [s.selection.id] : [];
    const snippet = copyNodes(s.flow, ids);
    if (snippet) clipboard = { snippet, pastes: 0 };
  }
  /** Cmd/Ctrl+V: a copy a little lower and to the right each time, picked so it can be moved at once. One undo step. */
  function pasteCopied(): void {
    if (!clipboard) return;
    clipboard.pastes += 1;
    const r = pasteSnippet(s.flow, clipboard.snippet, 40 * clipboard.pastes, 40 * clipboard.pastes);
    if (!commit(r) || !r.ok || !r.ids) return;
    markGroup(r.ids);
  }
  function addAtCenter(type: NodeType): void {
    const { w, h: hh } = size();
    let x = Math.round(s.view.x + w / (2 * s.view.scale)),
      y = Math.round(s.view.y + hh / (2 * s.view.scale));
    for (
      let i = 0;
      i < 40 && s.flow.nodes.some((n) => Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 40);
      i++
    ) {
      x += 40;
      y += 40;
    }
    const r = addNode(s.flow, type, x, y);
    if (!commit(r) || !r.ok || !r.id) return;
    select({ kind: 'node', id: r.id }, false);
    (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
  }
  function undo(): void {
    const prev = history.undo(s.flow);
    if (prev) {
      s.flow = prev;
      afterHistory();
    }
  }
  function redo(): void {
    const next = history.redo(s.flow);
    if (next) {
      s.flow = next;
      afterHistory();
    }
  }
  function afterHistory(): void {
    s.textDirty = false;
    if (s.selection?.kind === 'node' && !s.flow.nodes.some((n) => n.id === s.selection!.id))
      s.selection = null;
    if (s.selection?.kind === 'edge' && !s.flow.edges.some((e) => e.id === s.selection!.id))
      s.selection = null;
    say('');
    redraw();
    renderSide();
    updateNote();
    persist();
  }
  return {
    say,
    commit,
    select,
    nameOf,
    describe,
    labelOf,
    resizeTextSelected,
    resizeSelected,
    addLinked,
    plusClick,
    arrange,
    alignCol,
    markGroup,
    copySelected,
    pasteCopied,
    addAtCenter,
    undo,
    redo,
  };
}
