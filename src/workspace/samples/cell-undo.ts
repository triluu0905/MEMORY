// Cell edits in the sample table join the shared undo list (specs/cell-undo, R1 to R9).
// On focus a cell's model value is noted; when focus leaves and the model value differs, one undo entry is pushed.
// Values are read from the model, not the DOM, so a re-render while the cell has focus loses nothing.
import { COND } from '../core/constants';
import { onUndo, pushUndo, undoLast } from '../core/feedback';
import { S, STORE } from '../core/state';
import { findStep, touch, walk } from '../core/tree';
import { getPath, setPath } from '../core/util';
import { archivedRoot } from '../trash/archive-guard';

type Snap = { step?: string; sample?: string; path: string; old: any; oldMaster?: string };
let pending: Snap | null = null;

const RESULT: Record<string, string> = { yield: 'Hiệu suất', m0: 'Ban đầu', m1: 'Sau phản ứng' };

/** The field name shown in the undo message. */
function fieldName(path: string): string {
  let m: RegExpExecArray | null;
  if (/^chems\.\d+\.name$/.test(path)) return 'Hóa chất';
  if (/^chems\.\d+\.amount$/.test(path)) return 'Định lượng';
  if (/^chems\.\d+\.unit$/.test(path)) return 'Đơn vị';
  if (/^cond\.conc\..+\.u$/.test(path)) return 'Đơn vị nồng độ';
  if (/^cond\.conc\./.test(path)) return 'Nồng độ';
  if ((m = /^cond\.(\w+)/.exec(path))) {
    const key = m[1];
    const c = COND.find((x: any) => x[0] === key);
    return c ? c[1] : key;
  }
  if ((m = /^res\.(\w+)/.exec(path))) return RESULT[m[1]] || 'Kết quả';
  if (path === 'note') return 'Ghi chú';
  if (path === 'procText') return 'Cách làm';
  if (path === 'code') return 'Mã mẫu';
  return 'ô';
}

function findSample(id: string): { p: any; s: any } | null {
  let r: { p: any; s: any } | null = null;
  walk(S.projects, (p: any) => {
    p.samples.forEach((s: any) => {
      if (s.id === id) r = { p, s };
    });
  });
  return r;
}

const norm = (v: any) => (v == null ? '' : String(v));
const isName = (path: string) => /^chems\.\d+\.name$/.test(path);
function chemOf(st: any, path: string): any {
  return st.chems[Number(path.split('.')[1])];
}

/** A table cell this feature tracks: a step field or a sample code inside the main view, never inside a dialog. */
function snapOf(el: HTMLElement): Snap | null {
  if (
    !(
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    )
  )
    return null;
  if (!el.closest('#view') || el.closest('dialog,[role="dialog"]') || STORE.role === 'viewer')
    return null;
  const d = el.dataset;
  if (d.step && d.path) {
    const f = findStep(d.step);
    if (!f) return null;
    const snap: Snap = { step: d.step, path: d.path, old: getPath(f.st, d.path) };
    if (isName(d.path)) {
      const c = chemOf(f.st, d.path);
      snap.oldMaster = c && c.masterId;
    }
    return snap;
  }
  if (d.sample) {
    const o = findSample(d.sample);
    return o ? { sample: d.sample, path: 'code', old: o.s.code } : null;
  }
  return null;
}

/** Current model state of a noted cell, or null when its sample or trial is gone. */
function current(sn: Snap): { p: any; s: any; st?: any; value: any; master?: string } | null {
  if (sn.sample) {
    const o = findSample(sn.sample);
    return o ? { p: o.p, s: o.s, value: o.s.code } : null;
  }
  const f = findStep(sn.step!);
  if (!f) return null;
  if (isName(sn.path)) {
    const c = chemOf(f.st, sn.path);
    if (!c) return null;
    return { p: f.p, s: f.s, st: f.st, value: c.name, master: c.masterId };
  }
  return { p: f.p, s: f.s, st: f.st, value: getPath(f.st, sn.path) };
}

function flush(): void {
  const sn = pending;
  pending = null;
  if (!sn) return;
  const now = current(sn);
  if (!now || (norm(now.value) === norm(sn.old) && now.master === sn.oldMaster)) return; // R2: no change, no entry
  const typed = now.value,
    typedMaster = now.master;
  pushUndo('Đã sửa ' + fieldName(sn.path) + ' của mẫu ' + now.s.code, () => {
    const c = current(sn);
    if (!c) return 'Mẫu không còn'; // R6
    if (archivedRoot(c.p.id)) return 'Dự án đã lưu trữ'; // R5
    if (c.st && c.st.done) return 'Lần thử đã Xong'; // R5
    if (norm(c.value) !== norm(typed) || c.master !== typedMaster) return 'Ô đã được sửa sau đó'; // R4
    if (sn.sample) c.s.code = sn.old;
    else if (isName(sn.path)) {
      const chem = chemOf(c.st, sn.path);
      chem.name = sn.old;
      if (sn.oldMaster) chem.masterId = sn.oldMaster;
      else delete chem.masterId;
    } // R8
    else setPath(c.st, sn.path, sn.old);
    if (c.st && sn.path !== 'date') c.st.upd = Date.now();
    touch(c.p);
    return true; // R9: undoLast saves, so sample history gets a new row
  });
}

document.addEventListener('focusin', (e) => {
  flush();
  pending = snapOf(e.target as HTMLElement);
});
document.addEventListener('focusout', () => flush());
// R3: inside a cell the browser undoes typing. A cell not yet changed since focus has nothing to undo, so Ctrl/⌘+Z
// there undoes the list; this covers Tab to the next cell, then Ctrl/⌘+Z.
document.addEventListener(
  'keydown',
  (e) => {
    if (
      !(e.metaKey || e.ctrlKey) ||
      e.shiftKey ||
      e.altKey ||
      e.key.toLowerCase() !== 'z' ||
      !pending
    )
      return;
    const now = current(pending);
    if (!now || norm(now.value) !== norm(pending.old) || now.master !== pending.oldMaster) return;
    e.preventDefault();
    e.stopPropagation(); // the global handler would run a second undo once the re-render moves focus out
    undoLast();
  },
  true,
);
// Another action pushed its own undo entry (paste, delete): the noted value restarts from the model, so that action is not counted twice.
onUndo({
  beforeUndo: flush,
  afterPush: () => {
    if (pending) {
      const now = current(pending);
      if (now) {
        pending.old = now.value;
        pending.oldMaster = now.master;
      } else pending = null;
    }
  },
});
