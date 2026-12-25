import type { FlowActions } from './view-actions.js';
import {
  buildScene,
  edgePath,
  routeEdge,
  type Flow,
  type FlowNode,
  type SceneNode,
} from './layout.js';
import { cloneFlow, connect, reconnectEdge, setEdgeBend, EDIT_LIMITS } from './model.js';
import { measure, idOf } from './view-dom.js';
import type { FlowCore } from './view-core.js';

// Mouse, touch and wheel on the drawing: pan, zoom, drag a box, connect, reconnect.

export function bindPointer(
  core: FlowCore,
  actions: FlowActions,
  openInline: (id: string) => void,
) {
  const { text, editing, s, stage, history } = core;
  const redraw: FlowCore['redraw'] = (...args) => core.redraw(...args);
  const updateNote: FlowCore['updateNote'] = (...args) => core.updateNote(...args);
  const persist: FlowCore['persist'] = (...args) => core.persist(...args);
  const apply: FlowCore['apply'] = (...args) => core.apply(...args);
  const toWorld: FlowCore['toWorld'] = (...args) => core.toWorld(...args);
  const zoomAt: FlowCore['zoomAt'] = (...args) => core.zoomAt(...args);
  const { commit, select, addLinked, plusClick, markGroup } = actions;

  // ---- pointer: pan, drag a node, connect ----------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  type Drag =
    | {
        kind: 'node';
        id: string;
        startFlow: Flow;
        ox: number;
        oy: number;
        px: number;
        py: number;
        moved: boolean;
        x0: number;
        y0: number;
        target: { x: number; y: number } | null;
        frame: number;
        group: string[];
        starts: Map<string, { x: number; y: number }>;
      }
    | {
        kind: 'connect';
        from: string;
        line: SVGPathElement | null;
        moved: number;
        px: number;
        py: number;
      }
    | {
        kind: 'reconnect';
        id: string;
        end: 'from' | 'to';
        line: SVGPathElement | null;
        moved: number;
        px: number;
        py: number;
      }
    | {
        kind: 'bend';
        id: string;
        axis: 'x' | 'y';
        startFlow: Flow;
        moved: boolean;
        px: number;
        py: number;
      }
    | { kind: 'marquee'; x0: number; y0: number; rect: SVGRectElement | null; moved: number }
    | { kind: 'pan'; moved: number };
  let drag: Drag | null = null;
  type NodeDrag = Extract<Drag, { kind: 'node' }>;

  /** A dashed elbow from a box to the pointer (or from the pointer to a box). Hidden while the two would overlap. */
  function showPreview(
    d: { line: SVGPathElement | null },
    from: SceneNode | null,
    to: SceneNode | null,
    p: { x: number; y: number },
    label: '' | 'yes' | 'no' = '',
  ): void {
    if (!s.svg) return;
    if (!d.line) {
      d.line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      d.line.setAttribute('fill', 'none');
      d.line.setAttribute('stroke', '#2563eb');
      d.line.setAttribute('stroke-width', '2');
      d.line.setAttribute('stroke-dasharray', '6 4');
      d.line.setAttribute('pointer-events', 'none');
      s.svg.appendChild(d.line);
    }
    const ghost = { cx: p.x, cy: p.y, w: 2, h: 2 };
    const pts = from
      ? routeEdge(from, ghost, label, from.type === 'decision')
      : to
        ? routeEdge(ghost, to, label, false)
        : null;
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
    const t = d.target,
      node = s.flow.nodes.find((n) => n.id === d.id);
    if (!t || !node || !s.svg) return;
    const lim = EDIT_LIMITS.coordinate;
    if (d.group.length > 1) {
      // A group moves together; the whole picture is redrawn (fine for a few dozen boxes).
      const s0 = d.starts.get(d.id),
        dx = Math.round(t.x) - (s0?.x ?? node.x),
        dy = Math.round(t.y) - (s0?.y ?? node.y);
      for (const id of d.group) {
        const n = s.flow.nodes.find((m) => m.id === id),
          o = d.starts.get(id);
        if (n && o) {
          n.x = Math.max(-lim, Math.min(lim, o.x + dx));
          n.y = Math.max(-lim, Math.min(lim, o.y + dy));
        }
      }
      redraw();
      return;
    }
    node.x = Math.max(-lim, Math.min(lim, Math.round(t.x)));
    node.y = Math.max(-lim, Math.min(lim, Math.round(t.y)));
    const next = buildScene(s.flow, text.labels, measure);
    // An arrow that appears or disappears (boxes start or stop overlapping) needs a real rebuild.
    if (next.edges.map((e) => e.id).join('|') !== s.scene.edges.map((e) => e.id).join('|')) {
      redraw();
      d.x0 = node.x;
      d.y0 = node.y;
      return;
    }
    s.scene = next;
    s.svg
      .querySelector(`[data-id="${CSS.escape(d.id)}"]`)
      ?.setAttribute('transform', `translate(${node.x - d.x0} ${node.y - d.y0})`);
    const byId = new Map<string, Element[]>();
    s.svg.querySelectorAll('[data-vis],[data-edge],[data-lbl]').forEach((el) => {
      const id =
        el.getAttribute('data-vis') ??
        el.getAttribute('data-edge') ??
        el.getAttribute('data-lbl') ??
        '';
      const list = byId.get(id);
      if (list) list.push(el);
      else byId.set(id, [el]);
    });
    for (const e of next.edges) {
      for (const el of byId.get(e.id) ?? []) {
        if (el.tagName === 'text') {
          el.setAttribute('x', String(e.lx));
          el.setAttribute('y', String(e.ly));
        } else el.setAttribute('d', edgePath(e.pts));
      }
    }
  }

  stage.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      drag = { kind: 'pan', moved: 99 };
      return;
    }
    const target = e.target as Element;
    if (editing) {
      const handle = target.closest('[data-handle]');
      const endHandle = target.closest('[data-ehandle]'),
        bendHandle = target.closest('[data-bend]');
      if (endHandle) {
        e.preventDefault();
        drag = {
          kind: 'reconnect',
          id: endHandle.getAttribute('data-eid') ?? '',
          end: endHandle.getAttribute('data-ehandle') === 'from' ? 'from' : 'to',
          line: null,
          moved: 0,
          px: e.clientX,
          py: e.clientY,
        };
        return;
      }
      if (bendHandle) {
        e.preventDefault();
        drag = {
          kind: 'bend',
          id: bendHandle.getAttribute('data-bend') ?? '',
          axis: bendHandle.getAttribute('data-axis') === 'x' ? 'x' : 'y',
          startFlow: s.flow,
          moved: false,
          px: e.clientX,
          py: e.clientY,
        };
        return;
      }
      const nodeEl = target.closest('.flow-svg [data-id]');
      const edgeEl = target.closest('[data-edge]');
      if (handle) {
        e.preventDefault();
        drag = {
          kind: 'connect',
          from: idOf(handle.closest('.flow-svg [data-id]')),
          line: null,
          moved: 0,
          px: e.clientX,
          py: e.clientY,
        };
        return;
      }
      if (nodeEl) {
        const id = idOf(nodeEl),
          node = s.flow.nodes.find((n) => n.id === id);
        if (node) {
          e.preventDefault();
          if (e.shiftKey) {
            // Shift+click adds or removes one box from the picked group.
            const group = new Set(
              s.marked.size > 1 ? s.marked : s.selection?.kind === 'node' ? [s.selection.id] : [],
            );
            if (group.has(id)) group.delete(id);
            else group.add(id);
            markGroup(group);
            drag = null;
            return;
          }
          const inGroup = s.marked.size > 1 && s.marked.has(id);
          if (!inGroup && (s.selection?.kind !== 'node' || s.selection.id !== id))
            select({ kind: 'node', id });
          const p = toWorld(e.clientX, e.clientY);
          const group = inGroup ? [...s.marked] : [id];
          const starts = new Map(
            group.map((g) => {
              const m = s.flow.nodes.find((n) => n.id === g) as FlowNode;
              return [g, { x: m.x, y: m.y }] as const;
            }),
          );
          drag = {
            kind: 'node',
            id,
            startFlow: s.flow,
            ox: node.x - p.x,
            oy: node.y - p.y,
            px: e.clientX,
            py: e.clientY,
            moved: false,
            x0: node.x,
            y0: node.y,
            target: null,
            frame: 0,
            group,
            starts,
          };
          return;
        }
      }
      if (edgeEl) {
        e.preventDefault();
        select({ kind: 'edge', id: (edgeEl as HTMLElement).dataset.edge ?? '' });
        drag = null;
        return;
      }
    }
    if (editing && e.shiftKey) {
      e.preventDefault();
      const p = toWorld(e.clientX, e.clientY);
      drag = { kind: 'marquee', x0: p.x, y0: p.y, rect: null, moved: 0 };
      return;
    }
    drag = { kind: 'pan', moved: 0 };
  });
  stage.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()],
        dist = Math.hypot(a.x - b.x, a.y - b.y);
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
      if (!drag.moved) s.flow = cloneFlow(s.flow); // one copy per drag; startFlow stays untouched for undo
      drag.moved = true;
      const p = toWorld(now.x, now.y);
      drag.target = { x: p.x + drag.ox, y: p.y + drag.oy };
      scheduleDragFrame(drag);
    } else if (drag.kind === 'marquee') {
      if (!s.svg) return;
      const p = toWorld(now.x, now.y);
      drag.moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      if (!drag.rect) {
        drag.rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        drag.rect.setAttribute('fill', 'rgba(37,99,235,0.08)');
        drag.rect.setAttribute('stroke', '#2563eb');
        drag.rect.setAttribute('stroke-dasharray', '6 4');
        drag.rect.setAttribute('pointer-events', 'none');
        s.svg.appendChild(drag.rect);
      }
      drag.rect.setAttribute('x', String(Math.min(drag.x0, p.x)));
      drag.rect.setAttribute('y', String(Math.min(drag.y0, p.y)));
      drag.rect.setAttribute('width', String(Math.abs(p.x - drag.x0)));
      drag.rect.setAttribute('height', String(Math.abs(p.y - drag.y0)));
    } else if (drag.kind === 'connect') {
      const from = s.scene.nodes.find((n) => n.id === (drag as { from: string }).from);
      if (!from || !s.svg) return;
      drag.moved = Math.hypot(now.x - drag.px, now.y - drag.py);
      if (drag.moved < 4) return;
      const p = toWorld(now.x, now.y);
      showPreview(drag, from, null, p);
    } else if (drag.kind === 'reconnect') {
      drag.moved = Math.hypot(now.x - drag.px, now.y - drag.py);
      if (drag.moved < 4) return;
      const ed = s.flow.edges.find((x) => x.id === (drag as { id: string }).id);
      const fixedId = ed ? ((drag as { end: string }).end === 'to' ? ed.fromId : ed.toId) : '';
      const fixed = s.scene.nodes.find((n) => n.id === fixedId);
      if (!ed || !fixed) return;
      const p = toWorld(now.x, now.y);
      if (drag.end === 'to') showPreview(drag, fixed, null, p, ed.label);
      else showPreview(drag, null, fixed, p, ed.label);
    } else if (drag.kind === 'bend') {
      if (!drag.moved && Math.hypot(now.x - drag.px, now.y - drag.py) < 3) return;
      if (!drag.moved) s.flow = cloneFlow(s.flow); // one copy per drag; startFlow stays untouched for undo
      drag.moved = true;
      const p = toWorld(now.x, now.y),
        ed = s.flow.edges.find((x) => x.id === (drag as { id: string }).id);
      if (ed) {
        ed.bend = Math.round(drag.axis === 'y' ? p.y : p.x);
        redraw();
      }
    } else {
      drag.moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      s.view.x -= (now.x - prev.x) / s.view.scale;
      s.view.y -= (now.y - prev.y) / s.view.scale;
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
        if (d.frame) {
          cancelAnimationFrame(d.frame);
          d.frame = 0;
        }
        if (cancelled) {
          s.flow = d.startFlow;
          redraw();
          return;
        }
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
      const x1 = Math.min(d.x0, p.x),
        x2 = Math.max(d.x0, p.x),
        y1 = Math.min(d.y0, p.y),
        y2 = Math.max(d.y0, p.y);
      markGroup(
        s.scene.nodes
          .filter((n) => n.cx >= x1 && n.cx <= x2 && n.cy >= y1 && n.cy <= y2)
          .map((n) => n.id),
      );
    } else if (d.kind === 'bend') {
      if (!d.moved) return;
      if (cancelled) {
        s.flow = d.startFlow;
        redraw();
        return;
      }
      history.record(d.startFlow);
      updateNote();
      persist();
    } else if (d.kind === 'reconnect') {
      d.line?.remove();
      if (cancelled || d.moved < 4) return;
      const to = idOf(
        document.elementFromPoint(e.clientX, e.clientY)?.closest('.flow-svg [data-id]') ?? null,
      );
      if (to) commit(reconnectEdge(s.flow, d.id, d.end, to));
    } else if (d.kind === 'connect') {
      d.line?.remove();
      if (cancelled) return;
      if (d.moved < 4) {
        plusClick(d.from);
        return;
      }
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.flow-svg [data-id]');
      const to = idOf(over ?? null);
      if (to && to !== d.from) commit(connect(s.flow, d.from, to));
      else if (!to) {
        const p = toWorld(e.clientX, e.clientY);
        addLinked('step', d.from, p);
      }
    } else if (editing && !cancelled && d.moved < 4 && s.selection) {
      select(null, false);
    }
  };
  stage.addEventListener('dblclick', (e) => {
    // A press redraws the SVG, so the event target can be the old, detached element: hit-test the point instead.
    const hit = document.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element);
    const id = hit.closest('[data-bend]')?.getAttribute('data-bend');
    if (editing && id) {
      e.preventDefault();
      commit(setEdgeBend(s.flow, id, null));
      return;
    }
    const nodeId = hit.closest('.flow-svg [data-id]')?.getAttribute('data-id');
    if (editing && nodeId) {
      e.preventDefault();
      openInline(nodeId);
    }
  });
  stage.addEventListener('pointerup', (e) => finish(e, false));
  stage.addEventListener('pointercancel', (e) => finish(e, true));
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      // Proportional to how far the wheel turned, so a trackpad's many tiny events zoom gently.
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
      zoomAt(
        e.clientX - r.left,
        e.clientY - r.top,
        Math.exp(-Math.max(-100, Math.min(100, dy)) * (e.ctrlKey ? 0.01 : 0.0015)),
      );
    },
    { passive: false },
  );
}
