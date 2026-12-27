// The layout a person uses for one project (specs/table-layout). It is theirs alone and lives in this browser:
// no save() and nothing in the project's data or history (D2, L29).

import { auth } from '../../lib/auth';
import { emptyLayout, parseLayout, writeLayout, type Layout } from '../../lib/table-layout';
import { S } from '../core/state';

// One entry per person and project, so two people on one browser never see each other's (L30).
const key = (pid: string) => 'memory.tlay.' + ((S.user && S.user.email) || '') + '.' + pid;
/** What this browser would not keep, held until the page is loaded again (L31). */
const unsaved = new Map<string, string>();

/** The saved layout, or null for the default table: feature off, nothing saved, or code that no longer reads. */
export function ownLayout(pid: string): Layout | null {
  if (!auth.features().tableLayout) return null;
  let code = unsaved.get(key(pid)) ?? null;
  if (code === null)
    try {
      code = localStorage.getItem(key(pid));
    } catch {}
  if (!code) return null;
  // Browser storage can be edited by hand: it is read by the same rules as a paste (C2).
  const read = parseLayout(code);
  return read.ok ? read.layout : null;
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
