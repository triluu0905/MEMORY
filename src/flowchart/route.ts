// Arrow routing for the flowchart: horizontal and vertical runs that go around the boxes. No DOM.

/** A point, [x, y]. */
export type Pt = readonly [number, number];

const LANE = 32;
const SIDE_LABEL = 22;

/** Drop repeated points and points in the middle of a straight run. */
function tidy(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) out.splice(i, 1);
  }
  return out;
}

export type Box = { cx: number; cy: number; w: number; h: number };
/** Half the width where side arrows attach. */
const halfW = (b: Box) => b.w / 2;
/** Boxes whose centres differ by no more than this get one straight arrow instead of a jog. */
const STRAIGHT_SNAP = 48;
export interface Route {
  pts: Pt[];
  axis: 'x' | 'y' | null;
  at: Pt | null;
}

const CLEAR = 12;
const bounds = (b: Box, grow: number) => ({
  l: b.cx - b.w / 2 - grow,
  r: b.cx + b.w / 2 + grow,
  t: b.cy - b.h / 2 - grow,
  b: b.cy + b.h / 2 + grow,
});

/** True when a straight run goes through the inside of any box (touching the edge is fine). */
function crosses(pts: readonly Pt[], obstacles: readonly Box[]): boolean {
  const rects = obstacles.map((o) => bounds(o, 4));
  for (let i = 1; i < pts.length; i++) {
    const x0 = Math.min(pts[i - 1][0], pts[i][0]),
      x1 = Math.max(pts[i - 1][0], pts[i][0]);
    const y0 = Math.min(pts[i - 1][1], pts[i][1]),
      y1 = Math.max(pts[i - 1][1], pts[i][1]);
    for (const r of rects) if (x1 > r.l && x0 < r.r && y1 > r.t && y0 < r.b) return true;
  }
  return false;
}

const DX = [1, 0, -1, 0],
  DY = [0, 1, 0, -1];
const dirOf = (p: Pt, q: Pt) => (q[0] > p[0] ? 0 : q[1] > p[1] ? 1 : q[0] < p[0] ? 2 : 3);

/**
 * Find a route around the boxes on a grid made of the box edges (plus a margin) and the two ports.
 * Cheapest path by length plus a penalty for every turn. Returns null when there is none or the grid is too big.
 */
function detour(
  start: Pt,
  startDir: number,
  end: Pt,
  endDir: number,
  a: Box,
  b: Box,
  others: readonly Box[],
): Pt[] | null {
  const s1: Pt = [start[0] + DX[startDir] * CLEAR, start[1] + DY[startDir] * CLEAR];
  const e1: Pt = [end[0] - DX[endDir] * CLEAR, end[1] - DY[endDir] * CLEAR];
  const rects = [bounds(a, 1), bounds(b, 1), ...others.map((o) => bounds(o, CLEAR))];
  const xset = new Set<number>([start[0], end[0], s1[0], e1[0], a.cx, b.cx]);
  const yset = new Set<number>([start[1], end[1], s1[1], e1[1], a.cy, b.cy]);
  for (const r of rects) {
    xset.add(r.l);
    xset.add(r.r);
    yset.add(r.t);
    yset.add(r.b);
  }
  const xs = [...xset].sort((p, q) => p - q),
    ys = [...yset].sort((p, q) => p - q);
  const X = xs.length,
    Y = ys.length;
  if (X * Y > 60000) return null;
  const ix = new Map(xs.map((v, i) => [v, i] as const)),
    iy = new Map(ys.map((v, i) => [v, i] as const));
  // blockedH[j*X+i]: the run from column i to i+1 on row j is inside a box. blockedV[j*X+i]: row j to j+1 on column i.
  const blockedH = new Uint8Array(X * Y),
    blockedV = new Uint8Array(X * Y);
  for (const r of rects) {
    const i0 = ix.get(r.l) as number,
      i1 = ix.get(r.r) as number,
      j0 = iy.get(r.t) as number,
      j1 = iy.get(r.b) as number;
    for (let j = j0 + 1; j < j1; j++) for (let i = i0; i < i1; i++) blockedH[j * X + i] = 1;
    for (let i = i0 + 1; i < i1; i++) for (let j = j0; j < j1; j++) blockedV[j * X + i] = 1;
  }
  const TURN = 30;
  const n = X * Y * 4;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap: [number, number][] = [];
  const push = (d: number, k: number) => {
    heap.push([d, k]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0],
      last = heap.pop() as [number, number];
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1,
          r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  const si = ix.get(s1[0]),
    sj = iy.get(s1[1]),
    ei = ix.get(e1[0]),
    ej = iy.get(e1[1]);
  if (si === undefined || sj === undefined || ei === undefined || ej === undefined) return null;
  const k0 = (sj * X + si) * 4 + startDir;
  dist[k0] = 0;
  push(0, k0);
  let goal = -1;
  while (heap.length) {
    const [d, k] = pop();
    if (d > dist[k]) continue;
    const dir = k & 3,
      cell = k >> 2,
      i = cell % X,
      j = (cell - i) / X;
    if (i === ei && j === ej) {
      goal = k;
      break;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === ((dir + 2) & 3)) continue;
      const ni = i + DX[nd],
        nj = j + DY[nd];
      if (ni < 0 || nj < 0 || ni >= X || nj >= Y) continue;
      const hit =
        nd === 0
          ? blockedH[j * X + i]
          : nd === 2
            ? blockedH[j * X + ni]
            : nd === 1
              ? blockedV[j * X + i]
              : blockedV[nj * X + i];
      if (hit) continue;
      const step = Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]);
      const nk = (nj * X + ni) * 4 + nd,
        cost = d + step + (nd === dir ? 0 : TURN);
      if (cost < dist[nk]) {
        dist[nk] = cost;
        prev[nk] = k;
        push(cost, nk);
      }
    }
  }
  if (goal < 0) return null;
  const path: Pt[] = [];
  for (let k = goal; k >= 0; k = prev[k]) {
    const cell = k >> 2,
      i = cell % X,
      j = (cell - i) / X;
    path.push([xs[i], ys[j]]);
  }
  path.reverse();
  return tidy([start, ...path, end]);
}

/**
 * Route one arrow with horizontal and vertical segments, from a port on the middle of a box side.
 * Target below: leave the bottom, enter the top (a decision's "no" leaves by the side). Target above (a loop back):
 * go out on the right side and come back in on the right side (a decision's "yes": the left side). Same row: leave one side, enter the facing side.
 * `bend` moves the one adjustable run (set by dragging). Without it, and when the plain route would pass through
 * another box in `obstacles`, a detour around the boxes is searched instead.
 */
export function routeEdgeFull(
  a: Box,
  b: Box,
  label: '' | 'yes' | 'no',
  isDecision: boolean,
  obstacles: readonly Box[] = [],
  bend?: number,
): Route | null {
  const aTop = a.cy - a.h / 2,
    aBot = a.cy + a.h / 2,
    aL = a.cx - halfW(a),
    aR = a.cx + halfW(a);
  const bTop = b.cy - b.h / 2,
    bBot = b.cy + b.h / 2,
    bL = b.cx - halfW(b),
    bR = b.cx + halfW(b);
  if (Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2)
    return null; // boxes overlap
  const my = (a.cy + b.cy) / 2,
    mx = (a.cx + b.cx) / 2;
  let route: Route;
  if (bTop > aBot) {
    if (isDecision && label === 'no' && Math.abs(b.cx - a.cx) > a.w / 2 + 10) {
      const side = b.cx >= a.cx ? aR : aL;
      route = {
        pts: tidy([
          [side, a.cy],
          [b.cx, a.cy],
          [b.cx, bTop],
        ]),
        axis: null,
        at: null,
      };
    } else {
      if (bend === undefined && Math.abs(a.cx - b.cx) <= STRAIGHT_SNAP) {
        // Nearly in line: one straight vertical arrow, halfway between the two centres.
        const x = Math.round(mx);
        route = {
          pts: [
            [x, aBot],
            [x, bTop],
          ],
          axis: null,
          at: null,
        };
      } else {
        const mid = bend ?? Math.round((aBot + bTop) / 2);
        route = {
          pts: tidy([
            [a.cx, aBot],
            [a.cx, mid],
            [b.cx, mid],
            [b.cx, bTop],
          ]),
          axis: a.cx === b.cx ? null : 'y',
          at: a.cx === b.cx ? null : [mx, mid],
        };
      }
    }
  } else if (bBot < aTop) {
    // A decision's "yes" loops round the left so it does not share a port (and a label spot) with "no".
    if (isDecision && label === 'yes') {
      const x = bend ?? Math.min(aL, bL) - LANE;
      route = {
        pts: tidy([
          [aL, a.cy],
          [x, a.cy],
          [x, b.cy],
          [bL, b.cy],
        ]),
        axis: 'x',
        at: [x, my],
      };
    } else {
      const x = bend ?? Math.max(aR, bR) + LANE;
      route = {
        pts: tidy([
          [aR, a.cy],
          [x, a.cy],
          [x, b.cy],
          [bR, b.cy],
        ]),
        axis: 'x',
        at: [x, my],
      };
    }
  } else if (b.cx > a.cx) {
    const mid = bend ?? Math.round((aR + bL) / 2);
    route = {
      pts: tidy([
        [aR, a.cy],
        [mid, a.cy],
        [mid, b.cy],
        [bL, b.cy],
      ]),
      axis: a.cy === b.cy ? null : 'x',
      at: a.cy === b.cy ? null : [mid, my],
    };
  } else {
    const mid = bend ?? Math.round((aL + bR) / 2);
    route = {
      pts: tidy([
        [aL, a.cy],
        [mid, a.cy],
        [mid, b.cy],
        [bR, b.cy],
      ]),
      axis: a.cy === b.cy ? null : 'x',
      at: a.cy === b.cy ? null : [mid, my],
    };
  }
  if (bend === undefined && obstacles.length && crosses(route.pts, obstacles)) {
    const p = route.pts;
    const around = detour(
      p[0],
      dirOf(p[0], p[1]),
      p[p.length - 1],
      dirOf(p[p.length - 2], p[p.length - 1]),
      a,
      b,
      obstacles,
    );
    if (around && !crosses(around, obstacles)) return { pts: around, axis: null, at: null };
  }
  return route;
}

/** Same as `routeEdgeFull`, points only. */
export function routeEdge(
  a: Box,
  b: Box,
  label: '' | 'yes' | 'no',
  isDecision: boolean,
  obstacles: readonly Box[] = [],
  bend?: number,
): Pt[] | null {
  return routeEdgeFull(a, b, label, isDecision, obstacles, bend)?.pts ?? null;
}

/** SVG path for an arrow: straight runs with small rounded corners. */
export function edgePath(pts: readonly Pt[], radius = 10): string {
  if (!pts.length) return '';
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    const next = pts[i + 1];
    if (!next) {
      d += `L${x} ${y}`;
      continue;
    }
    const prev = pts[i - 1];
    const r = Math.min(
      radius,
      Math.hypot(x - prev[0], y - prev[1]) / 2,
      Math.hypot(next[0] - x, next[1] - y) / 2,
    );
    const ux = Math.sign(x - prev[0]),
      uy = Math.sign(y - prev[1]),
      vx = Math.sign(next[0] - x),
      vy = Math.sign(next[1] - y);
    d += `L${x - ux * r} ${y - uy * r}Q${x} ${y} ${x + vx * r} ${y + vy * r}`;
  }
  return d;
}

/** Where the Yes / No word sits: beside the first run of the arrow, clear of the box. */
export function labelSpot(pts: readonly Pt[]): { x: number; y: number } {
  const [p, q] = [pts[0], pts[1] ?? pts[0]];
  if (p[0] === q[0])
    return {
      x: p[0] + SIDE_LABEL,
      y: p[1] + Math.min(Math.abs(q[1] - p[1]) / 2, 14) * Math.sign(q[1] - p[1] || 1),
    };
  return {
    x: p[0] + Math.min(Math.abs(q[0] - p[0]) / 2, 26) * Math.sign(q[0] - p[0]),
    y: p[1] - 12,
  };
}
