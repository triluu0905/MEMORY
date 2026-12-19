import { findP, findSample, touch } from '../core/tree';
import { route } from '../core/route';
import { STORE, chem, logA, save, step } from '../core/state';
import { paCanEdit } from '../../access/project-access-ui';
import { archivedRoot, askRestore } from '../trash/archive-guard';
import { esc, uid } from '../core/util';
import { render } from '../core/render';
import { pushUndo, toast } from '../core/feedback';
import { newSample } from '../events/events-input';
import { procSel } from '../project/process';
import { copyText } from './sample-menu';
/* ---------- copy and paste a whole sample (button, Ctrl/Cmd+C, Ctrl/Cmd+V) ----------
   The copy lives in memory, so it can be pasted into another project too.
   The sample code is also written to the system clipboard; a paste event whose text still equals
   that code means "paste the sample", any other clipboard text pastes as normal text. */
type Clip = { code: string; steps: any[] };
let clip: Clip | null = null;
let hoverSid = '';
/** Copy of one trial: new ids, nothing finished or pinned, and no uploaded files (those belong to the source). */
function cloneStep(st: any) {
  const c = JSON.parse(JSON.stringify(st));
  c.id = uid();
  c.done = 0;
  delete c.out;
  c.images = [];
  c.procFile = null;
  c.chems = (c.chems || []).map((x: any) => Object.assign(x, { id: uid() }));
  return c;
}
function setClip(next: Clip | null) {
  clip = next;
  document.body.classList.toggle('has-clip', !!next);
}
function hasClip(): boolean { return !!clip; }
function copySample(sid: string): void {
  const f = findSample(sid);
  if (!f) return;
  setClip({ code: f.s.code, steps: f.s.steps.map((st: any) => JSON.parse(JSON.stringify(st))) });
  void copyText(f.s.code);
  toast('Đã sao chép mẫu. Dán bằng nút dán hoặc Ctrl/⌘+V.');
}
/** Paste below `afterSid`, or at the end of the open project when there is no target row. */
async function pasteSample(afterSid: string | null): Promise<void> {
  if (!clip) return;
  const at = afterSid ? findSample(afterSid) : null;
  let p = at ? at.p : route.id ? findP(route.id) : null;
  if (!p) return;
  const root = archivedRoot(p.id);
  if (root) {
    /* An archived project is edited only after the user restores it, same as every other edit. */
    if (STORE.role === 'viewer' || !paCanEdit(p.id)) return;
    if (!(await askRestore(root.id))) return;
    p = findP(p.id);
    if (!p || archivedRoot(p.id)) return;
  }
  const ns = newSample(p);
  const pr = (at && p.processes.find((x: any) => x.id === at.s.processId)) || procSel(p);
  ns.processId = pr.id;
  ns.steps = pr.steps.map((_: any, i: number) => clip!.steps[i] ? cloneStep(clip!.steps[i]) : step({ chems: [chem('', '', 'g')], skip: true }));
  if (ns.steps.length && ns.steps.every((x: any) => x.skip)) delete ns.steps[0].skip;
  const pos = at ? p.samples.indexOf(at.s) + 1 : p.samples.length;
  p.samples.splice(pos, 0, ns);
  touch(p);
  logA('Dán mẫu <b>' + esc(ns.code) + '</b> từ ' + esc(clip.code), p.id);
  const pid = p.id, nid = ns.id, code = ns.code;
  pushUndo('Đã dán mẫu ' + code, () => {
    const q = findP(pid);
    const i = q ? q.samples.findIndex((s: any) => s.id === nid) : -1;
    if (!q || i < 0) return false;
    q.samples.splice(i, 1);
    touch(q);
    return true;
  });
  save();
  render();
  setTimeout(() => {
    const r = document.querySelector<HTMLElement>('tr[data-sid="' + nid + '"]');
    if (r) { r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); r.classList.add('flash'); }
  }, 50);
}
/** The row the user is working in: keyboard focus first, then the row under the pointer. */
function targetSid(): string | null {
  const a = document.activeElement as HTMLElement | null;
  const tr = a && a.closest ? a.closest<HTMLElement>('table.lab tr[data-sid]') : null;
  return (tr && tr.dataset.sid) || hoverSid || null;
}
function hasTextSelection(): boolean {
  const a = document.activeElement as HTMLInputElement | null;
  if (a && typeof a.selectionStart === 'number' && a.selectionStart !== a.selectionEnd) return true;
  const sel = window.getSelection();
  return !!sel && !sel.isCollapsed && sel.toString() !== '';
}
document.addEventListener('mouseover', e => {
  const tr = (e.target as HTMLElement).closest ? (e.target as HTMLElement).closest<HTMLElement>('table.lab tr[data-sid]') : null;
  hoverSid = tr ? tr.dataset.sid || '' : '';
});
document.addEventListener('keydown', e => {
  if (route.v !== 'project' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'c') return;
  if (hasTextSelection()) return; /* keep normal copy for selected text */
  const sid = targetSid();
  if (!sid) return;
  copySample(sid); /* no preventDefault: the system clipboard also gets the sample code */
});
document.addEventListener('paste', e => {
  if (route.v !== 'project' || !clip) return;
  const text = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim();
  if (text !== clip.code) return; /* the user copied something else since: paste it as text */
  e.preventDefault();
  void pasteSample(targetSid());
});
document.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest ? (e.target as HTMLElement).closest<HTMLElement>('[data-act="pasteSample"]') : null;
  if (!b) return;
  e.stopPropagation();
  void pasteSample(b.dataset.sample || null);
}, true);
export { copySample, pasteSample, hasClip, setClip };
