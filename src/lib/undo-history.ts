/** Undo and redo for the whole workspace data. No DOM.
 * A step holds only what one action changed, so undoing it leaves every other value alone.
 * A step is applied only while its values are still the ones the action left there; otherwise it is refused whole.
 * Held in memory: a page reload drops it. */

export const UNDO_LIMIT = 30;

/** An object key, or the element of an array that has this id. */
type Seg = string | { id: string };

type Op =
  | { t: 'set'; path: Seg[]; before: unknown; after: unknown }
  | { t: 'item'; path: Seg[]; id: string; before: unknown; after: unknown; prev: string | null }
  | { t: 'order'; path: Seg[]; before: string[]; after: string[] };

export interface Step {
  ops: Op[];
  label: string;
}

export type Direction = 'undo' | 'redo';

type Obj = Record<string, unknown>;
type Item = Obj & { id: string };

/** Edit timestamps. They move on every change, so they would make every older step look stale. */
const STAMPS = new Set(['updated', 'upd']);

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isItems = (v: unknown): v is Item[] =>
  Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string');
const copy = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
/** Own keys only: a field whose id is `constructor` must not read what every object inherits. */
const own = (o: Obj, k: string): unknown => (Object.hasOwn(o, k) ? o[k] : undefined);
const keysOf = (a: Obj, b: Obj) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !STAMPS.has(k));

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) return keysOf(a, b).every((k) => same(own(a, k), own(b, k)));
  return false;
}

function walkDiff(a: unknown, b: unknown, path: Seg[], out: Op[]): void {
  if (same(a, b)) return;
  if (isItems(a) && isItems(b)) {
    const inA = new Map(a.map((x) => [x.id, x]));
    const inB = new Map(b.map((x) => [x.id, x]));
    const oldOrder = a.filter((x) => inB.has(x.id)).map((x) => x.id);
    const newOrder = b.filter((x) => inA.has(x.id)).map((x) => x.id);
    if (!same(oldOrder, newOrder))
      out.push({ t: 'order', path, before: oldOrder, after: newOrder });
    a.forEach((x, i) => {
      if (!inB.has(x.id))
        out.push({
          t: 'item',
          path,
          id: x.id,
          before: copy(x),
          after: undefined,
          prev: a[i - 1]?.id ?? null,
        });
    });
    b.forEach((x, i) => {
      const old = inA.get(x.id);
      if (old) walkDiff(old, x, [...path, { id: x.id }], out);
      else
        out.push({
          t: 'item',
          path,
          id: x.id,
          before: undefined,
          after: copy(x),
          prev: b[i - 1]?.id ?? null,
        });
    });
    return;
  }
  if (isObj(a) && isObj(b)) {
    keysOf(a, b).forEach((k) => walkDiff(own(a, k), own(b, k), [...path, k], out));
    return;
  }
  out.push({ t: 'set', path, before: copy(a), after: copy(b) });
}

export function diff(before: unknown, after: unknown): Op[] {
  const out: Op[] = [];
  walkDiff(before, after, [], out);
  return out;
}

function resolve(root: unknown, path: Seg[]): unknown {
  return path.reduce<unknown>((node, seg) => {
    if (typeof seg === 'string') return isObj(node) ? own(node, seg) : undefined;
    return isItems(node) ? node.find((x) => x.id === seg.id) : undefined;
  }, root);
}

/** Apply one operation in place. False when the data no longer matches what the step left there. */
function applyOp(root: unknown, op: Op, dir: Direction): boolean {
  if (op.t === 'set') {
    const from = dir === 'undo' ? op.after : op.before;
    const to = dir === 'undo' ? op.before : op.after;
    const holder = resolve(root, op.path.slice(0, -1));
    const key = op.path[op.path.length - 1];
    if (!isObj(holder) || typeof key !== 'string' || !same(own(holder, key), from)) return false;
    if (to === undefined) delete holder[key];
    else holder[key] = copy(to);
    return true;
  }
  const list = resolve(root, op.path);
  if (!isItems(list)) return false;
  if (op.t === 'order') {
    const from = dir === 'undo' ? op.after : op.before;
    const to = dir === 'undo' ? op.before : op.after;
    const moved = new Set(from);
    const slots: number[] = [];
    list.forEach((x, i) => {
      if (moved.has(x.id)) slots.push(i);
    });
    if (
      !same(
        slots.map((i) => list[i].id),
        from,
      )
    )
      return false;
    const byId = new Map(list.map((x) => [x.id, x]));
    slots.forEach((slot, n) => (list[slot] = byId.get(to[n])!));
    return true;
  }
  const from = dir === 'undo' ? op.after : op.before;
  const to = dir === 'undo' ? op.before : op.after;
  const at = list.findIndex((x) => x.id === op.id);
  if (from === undefined) {
    if (at >= 0) return false;
    const prev = op.prev === null ? -1 : list.findIndex((x) => x.id === op.prev);
    list.splice(op.prev !== null && prev < 0 ? list.length : prev + 1, 0, copy(to) as Item);
    return true;
  }
  if (at < 0 || !same(list[at], from)) return false;
  list.splice(at, 1);
  return true;
}

/** All operations or none: tried on a copy first, then applied to the live data so held references stay valid. */
export function applyStep(root: unknown, step: Step, dir: Direction): boolean {
  const trial = copy(root);
  if (!step.ops.every((op) => applyOp(trial, op, dir))) return false;
  step.ops.forEach((op) => applyOp(root, op, dir));
  return true;
}

/** The ids of the objects each operation goes through or adds or removes, outermost first. */
export function touchedIds(step: Step): { ids: string[]; key: string }[] {
  return step.ops.map((op) => {
    const ids = op.path.flatMap((s) => (typeof s === 'string' ? [] : [s.id]));
    if (op.t === 'item') ids.push(op.id);
    const last = op.path[op.path.length - 1];
    return { ids, key: typeof last === 'string' ? last : '' };
  });
}

export class UndoHistory {
  private base: unknown;
  private past: Step[] = [];
  private future: Step[] = [];
  constructor(
    private readonly read: () => unknown,
    private readonly limit = UNDO_LIMIT,
  ) {
    this.base = copy(read());
  }

  /** Record what changed since the last call. A new change drops the redo list. Returns the new step. */
  commit(label = ''): Step | null {
    const now = this.read();
    const ops = diff(this.base, now);
    if (!ops.length) return null;
    this.base = copy(now);
    const step = { ops, label };
    this.past.push(step);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    return step;
  }

  /** Take the data as it is now as the starting point, keeping the steps: for a change no one made. */
  rebase(): void {
    this.base = copy(this.read());
  }

  /** Forget every step, after a change that must not be undone. */
  reset(): void {
    this.base = copy(this.read());
    this.past = [];
    this.future = [];
  }

  peek(dir: Direction): Step | null {
    const list = dir === 'undo' ? this.past : this.future;
    return list[list.length - 1] ?? null;
  }

  /** Take the newest step in this direction and apply it. A refused step is dropped. */
  run(dir: Direction): { step: Step; ok: boolean } | null {
    const step = (dir === 'undo' ? this.past : this.future).pop();
    if (!step) return null;
    const ok = applyStep(this.read(), step, dir);
    if (ok) (dir === 'undo' ? this.future : this.past).push(step);
    this.base = copy(this.read());
    return { step, ok };
  }
}
