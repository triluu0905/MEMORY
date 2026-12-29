// The layout a person uses for one project (specs/table-layout). It is theirs alone and lives in this browser:
// no save() and nothing in the project's data or history (D2, L29).

import { auth } from '../../lib/auth';
import {
  changed,
  differs,
  emptyLayout,
  parseLayout,
  redone,
  startHistory,
  undone,
  writeLayout,
  type Layout,
  type LayoutEdit,
} from '../../lib/table-layout';
import { toast } from '../core/feedback';
import { S } from '../core/state';

// One entry per person and project, so two people on one browser never see each other's (L30).
const key = (pid: string) => 'memory.tlay.' + ((S.user && S.user.email) || '') + '.' + pid;
/** What this browser would not keep, held until the page is loaded again (L31). */
const unsaved = new Map<string, string>();

/** Saved code already reported as unreadable, so it is said once (L31). */
const reported = new Set<string>();

/* ---------- editing ---------- */

/** The one edit in progress. It is kept outside the page and the project, so a redraw or new data keeps it. */
let edit: (LayoutEdit & { pid: string; picked: number | null }) | null = null;
export const editing = (pid?: string) =>
  edit && (pid === undefined || edit.pid === pid) ? edit : null;
export function startEdit(pid: string, from: Layout): void {
  edit = { ...startHistory(from), pid, picked: null };
}
export function changeEdit(next: (now: Layout) => Layout): void {
  if (edit) edit = { ...edit, ...changed(edit, next(edit.now)) };
}
export function travelEdit(back: boolean): void {
  if (edit) edit = { ...edit, ...(back ? undone : redone)(edit) };
}
export function pickColumn(at: number): void {
  if (edit) edit.picked = edit.picked === at ? null : at;
}
/** End the edit, keeping it when `keep` and something changed (R18). False when this browser would not. */
export function endEdit(keep: boolean): boolean {
  const last = edit;
  edit = null;
  return !last || !keep || !differs(last) || saveLayout(last.pid, last.now);
}

/**
 * The layout to draw, or null for the default table: feature off, nothing saved, or code that no longer reads.
 */
export function ownLayout(pid: string): Layout | null {
  if (!auth.features().tableLayout) return null;
  if (edit?.pid === pid) return edit.now;
  let code = unsaved.get(key(pid)) ?? null;
  if (code === null)
    try {
      code = localStorage.getItem(key(pid));
    } catch {}
  if (!code) return null;
  // Browser storage can be edited by hand: it is read by the same rules as a paste (C2).
  const read = parseLayout(code);
  if (read.ok) return read.layout;
  if (!reported.has(key(pid))) {
    reported.add(key(pid));
    queueMicrotask(() => toast('Bố cục đã lưu không đọc được. Đang dùng bảng mặc định.'));
  }
  return null;
}

/** Keep a layout; an empty one goes back to the default table. False when this browser would not keep it. */
export function saveLayout(pid: string, layout: Layout): boolean {
  const code = writeLayout(layout);
  const isDefault = code === writeLayout(emptyLayout());
  try {
    if (isDefault) localStorage.removeItem(key(pid));
    else localStorage.setItem(key(pid), code);
    unsaved.delete(key(pid));
    return true;
  } catch {
    unsaved.set(key(pid), isDefault ? '' : code);
    return false;
  }
}
