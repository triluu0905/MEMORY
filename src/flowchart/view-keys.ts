import type { FlowActions } from './view-actions.js';
import { deleteEdge, deleteNode, deleteNodes, moveNodes, setEdgeBend, moveNode } from './model.js';
import { idOf } from './view-dom.js';
import type { FlowCore } from './view-core.js';

// Keyboard of the drawing and the panel.

export function bindKeys(core: FlowCore, actions: FlowActions, openInline: (id: string) => void) {
  const { editing, s, stage, side, panel, history } = core;
  const redraw: FlowCore['redraw'] = (...args) => core.redraw(...args);
  const persist: FlowCore['persist'] = (...args) => core.persist(...args);
  const apply: FlowCore['apply'] = (...args) => core.apply(...args);
  const size: FlowCore['size'] = (...args) => core.size(...args);
  const zoomAt: FlowCore['zoomAt'] = (...args) => core.zoomAt(...args);
  const {
    commit,
    select,
    resizeSelected,
    addLinked,
    arrange,
    alignCol,
    markGroup,
    copySelected,
    pasteCopied,
    undo,
    redo,
  } = actions;

  stage.addEventListener('keydown', (e) => {
    if (editing && s.marked.size > 1) {
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        commit(deleteNodes(s.flow, s.marked));
        stage.focus();
        return;
      }
      if (arrows[e.key]) {
        e.preventDefault();
        const step = e.shiftKey ? 50 : 10;
        commit(moveNodes(s.flow, s.marked, arrows[e.key][0] * step, arrows[e.key][1] * step));
        return;
      }
    }
    const target = e.target as Element;
    const nodeEl = target.closest('.flow-svg [data-id]'),
      edgeEl = target.closest('[data-edge]');
    if (editing && (nodeEl || edgeEl)) {
      if (nodeEl) {
        const id = idOf(nodeEl);
        const arrows: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        if (arrows[e.key]) {
          const node = s.flow.nodes.find((n) => n.id === id);
          if (node) {
            const step = e.shiftKey ? 50 : 10;
            e.preventDefault();
            history.record(s.flow);
            const r = moveNode(
              s.flow,
              id,
              node.x + arrows[e.key][0] * step,
              node.y + arrows[e.key][1] * step,
            );
            if (r.ok) {
              s.flow = r.flow;
              redraw();
              persist();
            }
          }
          return;
        }
        if (e.key === 'Enter' || e.key === 'F2') {
          e.preventDefault();
          openInline(id);
          return;
        }
        if (e.key === ' ') {
          e.preventDefault();
          if (s.selection?.kind !== 'node' || s.selection.id !== id) select({ kind: 'node', id });
          (side.querySelector('textarea') as HTMLTextAreaElement | null)?.focus();
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          commit(deleteNode(s.flow, id));
          stage.focus();
          return;
        }
      } else if (edgeEl) {
        const id = (edgeEl as HTMLElement).dataset.edge ?? '';
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select({ kind: 'edge', id });
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          commit(deleteEdge(s.flow, id));
          stage.focus();
          return;
        }
        const nudge: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        };
        const se = s.scene.edges.find((x) => x.id === id);
        if (nudge[e.key] && se?.bendAxis && se.bendAt) {
          e.preventDefault();
          const step = e.shiftKey ? 50 : 10,
            [dx, dy] = nudge[e.key];
          commit(
            setEdgeBend(
              s.flow,
              id,
              se.bendAxis === 'y' ? se.bendAt[1] + dy * step : se.bendAt[0] + dx * step,
            ),
          );
          return;
        }
      }
      return;
    }
    const step = 40 / s.view.scale;
    if (e.key === 'ArrowLeft') s.view.x -= step;
    else if (e.key === 'ArrowRight') s.view.x += step;
    else if (e.key === 'ArrowUp') s.view.y -= step;
    else if (e.key === 'ArrowDown') s.view.y += step;
    else if (e.key === '+' || e.key === '=') zoomAt(size().w / 2, size().h / 2, 1.2);
    else if (e.key === '-') zoomAt(size().w / 2, size().h / 2, 1 / 1.2);
    else return;
    e.preventDefault();
    apply();
  });
  panel.addEventListener('keydown', (e) => {
    if (!editing) return;
    const t = e.target as HTMLElement;
    const mod = e.ctrlKey || e.metaKey;
    if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.tagName === 'SELECT') return;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      markGroup(s.flow.nodes.map((n) => n.id));
      return;
    }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copySelected();
      return;
    }
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      pasteCopied();
      return;
    }
    // Tab / Shift+Tab only while the selected box itself has focus, so Tab still moves between boxes otherwise.
    if (
      e.key === 'Tab' &&
      !mod &&
      !e.altKey &&
      s.selection?.kind === 'node' &&
      idOf(t.closest('.flow-svg [data-id]')) === s.selection.id
    ) {
      e.preventDefault();
      addLinked(e.shiftKey ? 'product' : 'step');
      return;
    }
    if (!mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      arrange();
      return;
    }
    if (!mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      alignCol();
      return;
    }
    if (!mod && (e.key === '[' || e.key === ']')) {
      e.preventDefault();
      resizeSelected(e.key === ']' ? 1 : -1);
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  });
}
