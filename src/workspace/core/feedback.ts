import { $ } from './util';
import { S, STORE, save, onBeforeSave } from './state';
import { findP, findStep, pathOf, touch } from './tree';
import { go, route } from './route';
import { UndoHistory, touchedIds, type Direction, type Step } from '../../lib/undo-history';
import { pruneAnalysisLinks } from '../analysis/analysis-prune';
import { render } from './render';
import { renderTree } from '../shell/sidebar';
import { language, translateText } from '../../lib/i18n';
var toastTimer: ReturnType<typeof setTimeout>;
function toast(m: string): void {
  var t = $('toast');
  t.textContent = m;
  t.classList.remove('act');
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    t.classList.remove('on');
  }, 2200);
}
var delFiles: any = {};
// Files once scheduled for removal, and those whose removal has started: a step cannot bring the latter back.
var removed = new Set<string>(),
  gone = new Set<string>();

var MACK = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
function hideToast() {
  var t = $('toast');
  clearTimeout(toastTimer);
  t.classList.remove('on', 'act');
}
function toastUndo(m: string): void {
  var t = $('toast');
  t.textContent = '';
  var a = document.createElement('span');
  a.textContent = m;
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'toast-undo';
  b.textContent = MACK ? 'Hoàn tác (⌘Z)' : 'Hoàn tác (Ctrl+Z)';
  b.onclick = function () {
    undoLast();
  };
  var x = document.createElement('button');
  x.type = 'button';
  x.className = 'toast-x';
  x.title = 'Đóng (Esc)';
  x.setAttribute('aria-label', 'Đóng');
  x.textContent = '×';
  x.onclick = hideToast;
  t.appendChild(a);
  t.appendChild(b);
  t.appendChild(x);
  t.classList.add('on', 'act');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
// Undo and redo for the whole workspace (lib/undo-history). Every save records one step; typing in a field
// becomes one step when focus leaves it. Kept in memory, so a reload drops it.
var past: UndoHistory | null = null;
var fresh: Step | null = null;

/** Start from the data as loaded. Viewers change nothing, so they get no history. */
function startHistory(): void {
  if (STORE.role === 'viewer') return;
  past = new UndoHistory(() => ({ projects: S.projects, charts: S.charts || [] }));
}
/** A change the app makes by itself (sample data on first visit) is not an action to undo. */
function unrecorded(change: () => void): void {
  record();
  change();
  if (past) past.rebase();
}
/** After a change that must not be undone (permanent delete). */
function forgetHistory(): void {
  if (past) past.reset();
}
/** A field where the browser's own undo of typed text applies. */
function typing(el: Element | null = document.activeElement): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement)
    return !/^(checkbox|radio|button|submit|range|color|file)$/.test(el.type);
  return el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable;
}
function record(): Step | null {
  if (!past) return null;
  pruneAnalysisLinks(S.projects);
  const made = past.commit();
  if (made) {
    fresh = made;
    setTimeout(() => (fresh = null));
  }
  return made;
}
onBeforeSave(() => {
  if (!typing()) record();
});

/** Names the step the current action made and offers to undo it. */
/** `note` is shown once with the label, but is not part of the step's name when it is undone later. */
function pushUndo(label: string, note = ''): void {
  const step = record() || fresh;
  if (step) step.label = label;
  toastUndo(label + note);
}

/** Why a step may not be applied now: archived projects and finished trials stay locked. */
function lockReason(step: Step): string | null {
  const touched = touchedIds(step);
  const unarchives = touched.some((t) => t.key === 'archived');
  for (const t of touched) {
    for (const id of t.ids) {
      if (!unarchives && pathOf(id).some((p: any) => p.archived)) return 'Dự án đã lưu trữ';
      const f = findStep(id);
      if (f && f.st.done && !touched.some((o) => o.key === 'done' && o.ids.includes(id)))
        return 'Lần thử đã Xong';
    }
  }
  return null;
}
function bringsBackGoneFile(step: Step, dir: Direction): boolean {
  const values = JSON.stringify(step.ops.map((o) => (dir === 'undo' ? o.before : o.after)));
  return [...gone].some((id) => values.includes('"' + id + '"'));
}
/** Keep the uploaded files in step with the data: cancel a pending removal, or schedule one again. */
async function syncFiles(): Promise<void> {
  const data = JSON.stringify(S.projects);
  const drop: string[] = [];
  removed.forEach((id) => {
    if (data.includes('"' + id + '"')) restoreFile({ id });
    else if (delFiles[id] === undefined && !gone.has(id)) {
      removeFileLater({ id });
      drop.push(id);
    }
  });
  if (!drop.length) return;
  if (await STORE.flush()) drop.forEach(commitFileRemove);
  else drop.forEach((id) => delete delFiles[id]);
}

function travel(dir: Direction): void {
  record();
  const next = past && past.peek(dir);
  if (!past || !next) {
    toast(dir === 'undo' ? 'Không có thao tác để hoàn tác' : 'Không có thao tác để làm lại');
    return;
  }
  const locked = lockReason(next);
  if (locked) {
    toast(undoText(false, dir, '') + '. ' + translateText(locked));
    return;
  }
  if (bringsBackGoneFile(next, dir)) {
    toast(undoText(false, dir, '') + '. ' + translateText('Tệp đã bị xóa khỏi máy chủ'));
    return;
  }
  const done = past.run(dir)!;
  if (!done.ok) {
    toast(undoText(false, dir, '') + '. ' + translateText('Dữ liệu đã được sửa sau đó'));
    return;
  }
  touchedIds(done.step).forEach((t) =>
    t.ids.forEach((id) => {
      const p = findP(id);
      if (p) touch(p);
      const f = findStep(id);
      if (f) {
        f.st.upd = Date.now();
        touch(f.p);
      }
    }),
  );
  save();
  void syncFiles();
  // The open project or chart may be the thing this step removed.
  if (route.v === 'project' && route.id && !findP(route.id)) go('menu');
  else if (route.v === 'chart' && route.id && !S.charts.some((c: any) => c.id === route.id))
    go('chart');
  render();
  renderTree();
  toast(undoText(true, dir, done.step.label));
}
function undoLast(): void {
  travel('undo');
}
function redoLast(): void {
  travel('redo');
}
/** Ctrl/⌘+Z, Ctrl/⌘+Shift+Z or Ctrl+Y. */
function historyKey(e: KeyboardEvent): Direction | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  return k === 'y' && !e.shiftKey ? 'redo' : null;
}

// A field not yet changed since it took focus has no typing to undo, so the shortcut acts on the workspace there;
// this covers Tab to the next cell, or a new row that takes the cursor.
var atFocus = '';
const fieldValue = (el: Element) => (el as HTMLInputElement).value ?? el.textContent ?? '';
document.addEventListener('focusin', (e) => {
  record();
  atFocus = fieldValue(e.target as Element);
});
document.addEventListener('focusout', () => {
  record();
});
document.addEventListener(
  'keydown',
  (e) => {
    const dir = historyKey(e);
    const el = e.target as Element;
    if (!dir || !typing(el) || !el.closest('#view') || el.closest('dialog,[role="dialog"]')) return;
    // The table layout editor keeps its own history (specs/table-layout, R11).
    if (el.closest('[data-tlay]') || fieldValue(el) !== atFocus) return;
    e.preventDefault();
    e.stopPropagation();
    travel(dir);
  },
  true,
);
// "Đã xóa hóa chất 3" becomes "Đã hoàn tác: xóa hóa chất 3". Without its leading "Đã" the label matches no pattern,
// so in English translate the whole label first: "Undone: Chemical 3 deleted".
function undoText(done: boolean, dir: Direction, label: string): string {
  var en = language() === 'en';
  var undo = dir === 'undo';
  var head = en
    ? done
      ? undo
        ? 'Undone'
        : 'Redone'
      : undo
        ? 'Cannot undo'
        : 'Cannot redo'
    : (done ? 'Đã ' : 'Không thể ') + (undo ? 'hoàn tác' : 'làm lại');
  if (!label) return head;
  return head + ': ' + (en ? translateText(label) : label.replace(/^Đã /, ''));
}
function removeFileLater(f: { id?: string } | null | undefined): void {
  if (!f || !f.id) return;
  removed.add(f.id);
  delFiles[f.id] = 'wait';
}
function commitFileRemove(id: string): void {
  if (delFiles[id] !== 'wait') return;
  delFiles[id] = setTimeout(function () {
    delete delFiles[id];
    gone.add(id);
    STORE.remove(id).catch(function () {
      toast('Đã gỡ file nhưng chưa xóa khỏi máy chủ');
    });
  }, 30000);
}
function restoreFile(f: { id: string }): boolean {
  var h = delFiles[f.id];
  if (h === undefined) return false;
  if (h !== 'wait') clearTimeout(h);
  delete delFiles[f.id];
  return true;
}

export {
  toast,
  delFiles,
  hideToast,
  startHistory,
  forgetHistory,
  unrecorded,
  typing,
  historyKey,
  pushUndo,
  undoLast,
  redoLast,
  removeFileLater,
  commitFileRemove,
  restoreFile,
};
