/** Clicks and edits of the analysis results screens. Actions use data-an (not data-act) so viewers keep search, open and compare. */
import { go, route } from '../core/route';
import { findP, touch } from '../core/tree';
import { S, STORE, save, saveT } from '../core/state';
import {
  commitFileRemove,
  delFiles,
  pushUndo,
  removeFileLater,
  restoreFile,
  toast,
} from '../core/feedback';
import { closeDlg } from '../dialogs/dialogs';
import { render } from '../core/render';
import { choose } from '../events/events-input';
import { ANALYSIS_TYPES, canEditAnalysis, findAnalysis, stepOptionsHtml } from './analysis';
import { AF, AS, gridHtml } from './analysis-view';
import { createFromDlg, newDlg, sampleDlg, sampleLink, sampleNew } from './analysis-dialog';
import { downloadPeaks, downloadPng, drawSpec } from './analysis-mount';

const MAX_BYTES = 20 * 1024 * 1024,
  MAX_FILES = 30,
  MAX_LINKS = 200;
const EDIT_FIELDS = new Set(['title', 'other', 'date', 'by', 'inst', 'params', 'note', 'type']);
const byId = (id: string) => document.getElementById(id) as HTMLInputElement;

/** The open result, only when the user may change it. */
function editable() {
  const e = findAnalysis(route.id);
  if (!e || !canEditAnalysis(e.p)) {
    toast('Bạn không có quyền sửa kết quả này');
    return null;
  }
  return e;
}
function refreshList(): void {
  const grid = document.getElementById('anGrid');
  if (grid) grid.innerHTML = gridHtml();
  document
    .querySelectorAll<HTMLElement>('#anChips .an-chip')
    .forEach((c) => c.classList.toggle('on', (c.dataset.type || '') === AF.type));
}
/** Save now and only then schedule the removal of files, as the rest of the app does. */
async function saveThenRemove(files: Array<{ id: string }>): Promise<void> {
  if (saveT) clearTimeout(saveT);
  STORE.save(S);
  render();
  if (await STORE.flush()) files.forEach((f) => commitFileRemove(f.id));
  else
    files.forEach((f) => {
      delete delFiles[f.id];
    });
}

function removeFile(k: number): void {
  const e = editable();
  if (!e) return;
  const old = e.a.files.splice(k, 1)[0],
    aid = e.a.id;
  if (!old) return;
  AS.file = -1;
  AS.overlay = [];
  removeFileLater(old);
  pushUndo('Đã gỡ tệp ' + old.name, () => {
    const x = findAnalysis(aid);
    if (!x || !restoreFile(old)) return false;
    x.a.files.splice(Math.min(k, x.a.files.length), 0, old);
    touch(x.p);
    return true;
  });
  touch(e.p);
  void saveThenRemove([old]);
}
function deleteAnalysis(): void {
  const e = editable();
  if (!e) return;
  const list = e.p.analyses,
    at = list.indexOf(e.a),
    a = e.a,
    pid = e.p.id;
  list.splice(at, 1);
  a.files.forEach(removeFileLater);
  pushUndo('Đã xóa kết quả ' + (a.title || ''), () => {
    const p = findP(pid);
    if (!p || !a.files.every((f) => restoreFile(f))) return false;
    const back = p.analyses || (p.analyses = []);
    back.splice(Math.min(at, back.length), 0, a);
    touch(p);
    return true;
  });
  touch(e.p);
  go('analysis');
  void saveThenRemove(a.files);
}
function addFiles(): void {
  const e = editable();
  if (!e) return;
  const aid = e.a.id;
  choose('', true, async (files: File[]) => {
    const x = findAnalysis(aid);
    if (!x || !canEditAnalysis(x.p)) return;
    if (x.a.files.length + files.length > MAX_FILES) {
      toast('Tối đa ' + MAX_FILES + ' tệp cho mỗi kết quả');
      return;
    }
    if (files.some((f) => f.size > MAX_BYTES)) {
      toast('Mỗi tệp tối đa 20 MB');
      return;
    }
    const results = await Promise.allSettled(files.map((f) => STORE.upload(f)));
    const records = results
      .filter((r) => r.status === 'fulfilled')
      .map((r) => (r as PromiseFulfilledResult<any>).value);
    if (results.some((r) => r.status === 'rejected')) {
      await Promise.all(records.map((r) => STORE.remove(r.id).catch(() => null)));
      toast('Tải lên thất bại, chưa thêm tệp nào');
      return;
    }
    x.a.files.push(...records.map((r) => ({ id: r.id, name: r.name, size: r.size })));
    touch(x.p);
    save();
    render();
  });
}
function addLink(): void {
  const e = editable();
  if (!e) return;
  const sid = byId('anLs').value,
    stepId = byId('anLst').value;
  if (!sid) return;
  if (e.a.links.length >= MAX_LINKS) {
    toast('Đã đạt số liên kết tối đa');
    return;
  }
  if (e.a.links.some((l) => l.sid === sid && (l.stepId || '') === stepId)) {
    toast('Đã gắn với thí nghiệm này');
    return;
  }
  e.a.links.push(stepId ? { sid, stepId } : { sid });
  touch(e.p);
  save();
  render();
}

document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-an]');
  if (!b || (b as HTMLButtonElement).disabled) return;
  const k = Number(b.dataset.k);
  switch (b.dataset.an) {
    case 'new':
      newDlg();
      break;
    case 'create':
      void createFromDlg(b as HTMLButtonElement);
      break;
    case 'type':
      AF.type = b.dataset.type || '';
      refreshList();
      break;
    case 'open':
      closeDlg();
      AS.file = -1;
      AS.overlay = [];
      go('analysis', b.dataset.aid!);
      break;
    case 'back':
      AS.file = -1;
      AS.overlay = [];
      go('analysis');
      break;
    case 'smAttach':
      sampleLink(byId('anAtt').value, true);
      break;
    case 'smUnlink':
      sampleLink(b.dataset.aid!, false);
      break;
    case 'smNew':
      sampleNew();
      break;
    case 'del':
      deleteAnalysis();
      break;
    case 'addFile':
      addFiles();
      break;
    case 'link':
      addLink();
      break;
    case 'unlink': {
      const e = editable();
      if (e) {
        e.a.links.splice(k, 1);
        touch(e.p);
        save();
        render();
      }
      break;
    }
    case 'rmFile':
      removeFile(k);
      break;
    case 'spec':
      AS.file = AS.file === k ? -1 : k;
      AS.overlay = [];
      render();
      break;
    case 'png':
      downloadPng();
      break;
    case 'peakCsv':
      downloadPeaks();
      break;
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === 'anQ') {
    AF.q = t.value;
    refreshList();
    return;
  }
  const key = t.dataset && t.dataset.anF;
  if (!key || !EDIT_FIELDS.has(key) || key === 'type') return;
  const e = editable();
  if (!e) return;
  (e.a as any)[key] = t.value;
  touch(e.p);
  save();
});

document.addEventListener('change', (ev) => {
  const t = ev.target as HTMLInputElement;
  if (t.id === 'anProj') {
    AF.pid = t.value;
    refreshList();
    return;
  }
  if (t.id === 'anLs') {
    const e = findAnalysis(route.id),
      s = e && (e.p.samples || []).find((x: any) => x.id === t.value);
    byId('anLst').innerHTML = stepOptionsHtml(e!.p, s);
    return;
  }
  if (t.dataset.anF === 'type') {
    const e = editable();
    if (e && ANALYSIS_TYPES.includes(t.value)) {
      e.a.type = t.value;
      touch(e.p);
      save();
      render();
    }
    return;
  }
  switch (t.dataset.an) {
    case 'norm':
      AS.normalize = t.checked;
      void drawSpec();
      break;
    case 'pk':
      AS.peaks = t.checked;
      void drawSpec();
      break;
    case 'ov': {
      const id = t.dataset.fid!;
      AS.overlay = t.checked ? AS.overlay.concat(id) : AS.overlay.filter((x) => x !== id);
      void drawSpec();
      break;
    }
  }
});

/** "Kết quả phân tích" in the ⋯ menu of a sample. */
document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-act="sampleAnalysis"]');
  if (b) sampleDlg(b.dataset.sample);
});
