import { findP, findSample, touch } from '../core/tree';
import { route } from '../core/route';
import { editing } from '../project/table-layout-store';
import { STORE, chem, logA, save, step } from '../core/state';
import { paCanEdit } from '../../access/project-access-ui';
import { archivedRoot, askRestore } from '../trash/archive-guard';
import { esc, showRow, uid } from '../core/util';
import { render } from '../core/render';
import { pushUndo, toast } from '../core/feedback';
import { newSample } from '../events/events-input';
import { procSel } from '../project/process';
import { copyText } from './sample-menu';
import { isPresent } from '../../lib/trial-progress';
import { trialStepOf } from '../../lib/field-export';
import { carryValues, fieldsOf } from '../../lib/step-fields';
import type { StepField } from '../../lib/workspace-types';
/* ---------- copy and paste a whole sample (button, Ctrl/Cmd+C, Ctrl/Cmd+V) ----------
   The copy lives in memory, so it can be pasted into another project too.
   The sample code is also written to the system clipboard; a paste event whose text still equals
   that code means "paste the sample", any other clipboard text pastes as normal text. */
type Clip = { code: string; steps: any[]; fields: StepField[][] };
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
function hasClip(): boolean {
  return !!clip;
}
function copySample(sid: string): void {
  const f = findSample(sid);
  if (!f) return;
  setClip({
    code: f.s.code,
    steps: JSON.parse(JSON.stringify(f.s.steps)),
    // Field ids mean nothing in another procedure, so the names and units go along as they are now.
    fields: f.s.steps.map((_, i) =>
      JSON.parse(JSON.stringify(fieldsOf(trialStepOf(f.p, f.s, i) || {}))),
    ),
  });
  void copyText(f.s.code);
  toast('Đã sao chép mẫu. Dán bằng nút dán hoặc Ctrl/⌘+V.');
}
/** Paste below `afterSid`, or at the end of the open project when there is no target row. */
async function pasteSample(afterSid: string | null): Promise<void> {
  if (editing()) return; /* data is locked while the table layout is edited */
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
  const { steps, fields } = clip;
  ns.steps = pr.steps.map((_, i: number) =>
    steps[i] ? cloneStep(steps[i]) : step({ chems: [chem('', '', 'g')], skip: true }),
  );
  /* Values follow fields with the same name and unit; the rest are counted, also those of steps this procedure lacks. */
  let left = 0;
  steps.forEach((st, i) => {
    const { values, dropped } = carryValues(st, { fields: fields[i] }, pr.steps[i] || {});
    left += dropped;
    const to = ns.steps[i];
    if (!to) return;
    if (values) to.values = values;
    else delete to.values;
  });
  if (ns.steps.length && ns.steps.every((x: any) => !isPresent(x))) delete ns.steps[0].skip;
  const pos = at ? p.samples.indexOf(at.s) + 1 : p.samples.length;
  p.samples.splice(pos, 0, ns);
  touch(p);
  logA('Dán mẫu <b>' + esc(ns.code) + '</b> từ ' + esc(clip.code), p.id);
  const nid = ns.id,
    code = ns.code;
  pushUndo(
    'Đã dán mẫu ' + code,
    left ? '. ' + left + ' giá trị không dán vì bước không có trường cùng tên và đơn vị' : '',
  );
  save();
  render();
  showRow(nid);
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
document.addEventListener('mouseover', (e) => {
  const tr = (e.target as HTMLElement).closest
    ? (e.target as HTMLElement).closest<HTMLElement>('table.lab tr[data-sid]')
    : null;
  hoverSid = tr ? tr.dataset.sid || '' : '';
});
document.addEventListener('keydown', (e) => {
  if (
    route.v !== 'project' ||
    !(e.metaKey || e.ctrlKey) ||
    e.altKey ||
    e.shiftKey ||
    e.key.toLowerCase() !== 'c'
  )
    return;
  if (hasTextSelection()) return; /* keep normal copy for selected text */
  const sid = targetSid();
  if (!sid) return;
  copySample(sid); /* no preventDefault: the system clipboard also gets the sample code */
});
document.addEventListener('paste', (e) => {
  if (route.v !== 'project' || !clip) return;
  /* The "By sample" table is read only (specs/sample-view S7): no row there can take the copy. */
  if (document.querySelector('#view .svt, #view .svempty')) return;
  const text = ((e.clipboardData && e.clipboardData.getData('text')) || '').trim();
  if (text !== clip.code) return; /* the user copied something else since: paste it as text */
  e.preventDefault();
  void pasteSample(targetSid());
});
document.addEventListener(
  'click',
  (e) => {
    const b = (e.target as HTMLElement).closest
      ? (e.target as HTMLElement).closest<HTMLElement>('[data-act="pasteSample"]')
      : null;
    if (!b) return;
    e.stopPropagation();
    void pasteSample(b.dataset.sample || null);
  },
  true,
);
export { copySample, pasteSample, hasClip, setClip };
