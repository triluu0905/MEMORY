// Trash wiring: delete into the project's trash, restore from it. The undo toast and the Trash page share restoreFromTrash.
import {
  moveToTrash,
  restoreEntry,
  type MoveRequest,
  type RestoreResult,
  type TrashEntry,
} from '../../lib/trash';
import { findP, touch, walk } from '../core/tree';
import { S, SESS, STORE, chem, logA, step } from '../core/state';
import { pushUndo, toast } from '../core/feedback';
import { esc, uid } from '../core/util';
import { PEOPLE } from '../project/process';

export function actor() {
  const s = SESS as { id?: string; email?: string; name?: string };
  return {
    id: String(s.id || s.email || 'me')
      .replace(/[^A-Za-z0-9_-]/g, '_')
      .slice(0, 64),
    name: S.user?.name || s.name || '',
  };
}

export function usedSampleCodes(projectId: string): Set<string> {
  const codes = new Set<string>();
  walk(S.projects, (p: any) => {
    if (p.id === projectId) p.samples.forEach((s: any) => codes.add(s.code));
  });
  return codes;
}

function archivedAbove(projectId: string): boolean {
  let hit = false;
  const visit = (list: any[], blocked: boolean): void => {
    for (const p of list || []) {
      const b = blocked || !!p.archived;
      if (p.id === projectId) hit = b;
      visit(p.children, b);
    }
  };
  visit(S.projects, false);
  return hit;
}

/** Item 16: a restored step drops assignees who left the workspace, or the server refuses the save ('Assignee is not in this workspace').
 *  People who lost project rights are already stripped inside the trash by the server (strip-assignee). Skipped until the people list loaded. */
function dropGone(entry: { kind: string; item: any }): void {
  if (!PEOPLE.loaded || !PEOPLE.people.length) return;
  const here = new Set(PEOPLE.people.map((x) => x.id));
  const steps =
    entry.kind === 'procedure'
      ? entry.item?.steps || []
      : entry.kind === 'pstep'
        ? [entry.item]
        : [];
  for (const st of steps) {
    if (!st) continue;
    const ids = Array.isArray(st.assigneeIds) ? st.assigneeIds : st.ownerId ? [st.ownerId] : [];
    const keep = ids.filter((id: string) => here.has(id));
    if (keep.length !== ids.length) {
      st.assigneeIds = keep;
      delete st.ownerId;
    }
  }
}

/** Restore one entry. Returns the result so the caller can show the reason. */
export function restoreFromTrash(
  projectId: string,
  entryId: string,
  newCode?: string,
): RestoreResult {
  const p = findP(projectId);
  if (!p) return { ok: false, reason: 'missing' };
  const pending = (p.trash || []).find((x: any) => x.id === entryId);
  if (pending) dropGone(pending);
  const r = restoreEntry(p, entryId, {
    archived: archivedAbove(projectId),
    usedCodes: usedSampleCodes(projectId),
    newCode,
    blankStep: (absent: boolean) =>
      step(Object.assign({ chems: [chem('', '', 'g')] }, absent ? { skip: true } : {})),
  });
  if (r.ok) {
    touch(p);
    logA('Khôi phục <b>' + esc(r.entry.label) + '</b> từ thùng rác', p.id);
  }
  return r;
}

/** Delete into the trash. Returns false (with a toast) when the trash is full or the item is gone. */
export function trashDelete(
  p: any,
  request: MoveRequest,
  undoLabel: string,
  logText: string,
): TrashEntry | null {
  const r = moveToTrash(p, request, actor(), Date.now(), uid());
  if (r.ok === false) {
    toast(
      r.reason === 'full'
        ? 'Thùng rác đã đầy. Xóa vĩnh viễn bớt mục cũ trước'
        : 'Không tìm thấy mục cần xóa',
    );
    return null;
  }
  touch(p);
  logA(logText, p.id);
  const pid = p.id,
    eid = r.entry.id;
  pushUndo(undoLabel, () => restoreFromTrash(pid, eid).ok);
  return r.entry;
}

/** Server time, from the offset measured at load. Null when unknown: nothing is purged and no days are shown. */
export function serverNow(): number | null {
  const o = STORE.serverOffset;
  return o === null || o === undefined ? null : Date.now() + o;
}
