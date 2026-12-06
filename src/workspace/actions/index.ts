/* Click action registry. events-click.ts builds a context for every [data-act] click and calls dispatch() first.
 * A handler registered here replaces the matching case in the old switch; the switch stays as the fallback
 * until every case has moved (see "Memory Events Split Plan"). */
export interface ActionCtx {
  b: HTMLElement; /* the clicked [data-act] element */
  a: string; /* its data-act value; stacked actions (moveUp/moveDown) read this */
  sid: string | undefined; /* b.dataset.step */
  f: any; /* findStep(sid) result, or null */
  p: any; /* project from data-pid, else the route project, else null */
  e: Event;
}
export type ActionHandler = (ctx: ActionCtx) => void;

const registry = new Map<string, ActionHandler>();

/* Register one handler under one or more action names. A name registered twice is a bug, so it throws. */
export function register(names: string | string[], handler: ActionHandler): void {
  for (const n of Array.isArray(names) ? names : [names]) {
    if (registry.has(n)) throw new Error('click action registered twice: ' + n);
    registry.set(n, handler);
  }
}

/* Returns true when a registered handler ran, false when the caller must fall back to the old switch. */
export function dispatch(ctx: ActionCtx): boolean {
  const h = registry.get(ctx.a);
  if (!h) return false;
  h(ctx);
  return true;
}

export function registeredActions(): string[] {
  return [...registry.keys()];
}
