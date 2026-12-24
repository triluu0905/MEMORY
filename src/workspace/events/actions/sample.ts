import { register } from '.';
import { openContextMenu } from '../../../ui/context-menu';
import { ptab, setTab } from '../../core/route';
import { findP, findStep, touch, walk } from '../../core/tree';
import { rowStepId, sampleMenuItems, showRowMenu } from '../../samples/sample-menu';
import { copySample } from '../../samples/sample-clip';
import { openHistory } from '../../project/history';
import {
  commitFileRemove,
  delFiles,
  pushUndo,
  removeFileLater,
  restoreFile,
  toast,
} from '../../core/feedback';
import { S, STORE, chem, logA, save, saveT, step } from '../../core/state';
import { $, esc, showRow } from '../../core/util';
import { render } from '../../core/render';
import { closeDlg, condDlg, dhead, openDlg, resDlg } from '../../dialogs/dialogs';
import { procSelMem } from '../../project/process';
import { grpExpandAll } from '../../project/output';
import { csv } from '../../export/export-io';
import { choose, newSample } from '../events-input';
import { trashDelete } from '../../trash/trash-ops';
import { isPresent, trialProgress } from '../../../lib/trial-progress';

register('sampleMenu', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var smr = b.getBoundingClientRect();
  showRowMenu(
    b.dataset.sample as string,
    sampleMenuItems(b.dataset.sample as string, rowStepId(b.closest('tr'))),
    smr.left,
    smr.bottom + 4,
    b as HTMLElement,
  );
});

register('sampleHistory', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var hbtn = document.querySelector<HTMLElement>(
    'button[data-act="sampleMenu"][data-sample="' + b.dataset.sample + '"]',
  );
  if (hbtn) void openHistory(b.dataset.sample as string, hbtn);
});

register('copyCode', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  copySample(b.dataset.sample as string);
});

register('addSample', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  closeDlg();
  if (b.dataset.proc) procSelMem[p.id] = b.dataset.proc;
  if (ptab(p) !== 'work') setTab(p, 'work');
  grpExpandAll(p.id);
  var ns = newSample(p, Number(b.dataset.k) || 0);
  p.samples.push(ns);
  touch(p);
  logA('Thêm mẫu <b>' + esc(ns.code) + '</b> vào ' + esc(p.name), p.id);
  save();
  render();
  showRow(ns.id);
});

register('delSample', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  walk(S.projects, function (x) {
    var sm = x.samples.find(function (s) {
      return s.id === b.dataset.sample;
    });
    if (sm)
      trashDelete(
        x,
        { kind: 'sample', id: sm.id },
        'Đã xóa mẫu ' + sm.code,
        'Xóa mẫu <b>' + esc(sm.code) + '</b> (vào thùng rác)',
      );
  });
  save();
  render();
});

register('stepDone', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  f.st.done = f.st.done ? 0 : Date.now();
  touch(f.p);
  logA(
    (f.st.done ? 'Hoàn thành' : 'Bỏ hoàn thành') +
      ' bước ' +
      (f.s.steps.indexOf(f.st) + 1) +
      ' của mẫu ' +
      f.s.code,
    f.p,
  );
  save();
  render();
  toast(f.st.done ? 'Đã hoàn thành lần thử' : 'Đã bỏ hoàn thành');
});

register('addChem', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  f.st.chems.push(chem('', '', f.st.chems.length ? f.st.chems[f.st.chems.length - 1].unit : 'g'));
  save();
  render();
  setTimeout(function () {
    var ins = document.querySelectorAll<HTMLElement>(
      'input[data-step="' + esc(sid) + '"][data-path$=".name"]',
    );
    if (ins.length) ins[ins.length - 1].focus();
  }, 30);
});

register('delChem', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var ck = Number(b.dataset.k),
    rm = f.st.chems.splice(ck, 1)[0],
    cvv = f.st.cond && f.st.cond.conc ? f.st.cond.conc[rm.id] : undefined,
    csid = f.st.id;
  if (f.st.cond && f.st.cond.conc) delete f.st.cond.conc[rm.id];
  pushUndo('Đã xóa hóa chất ' + (rm.name || ck + 1), function () {
    var fs2 = findStep(csid);
    if (!fs2) return false;
    fs2.st.chems.splice(Math.min(ck, fs2.st.chems.length), 0, rm);
    if (cvv !== undefined) {
      fs2.st.cond = fs2.st.cond || {};
      fs2.st.cond.conc = fs2.st.cond.conc || {};
      fs2.st.cond.conc[rm.id] = cvv;
    }
    touch(fs2.p);
    return true;
  });
  save();
  render();
});

register('addImg', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  choose('image/*', true, async function (fs: File[]) {
    var results = await Promise.allSettled(
      fs.map(function (file: File) {
        return STORE.upload(file);
      }),
    );
    var records: any[] = [],
      failed: string[] = [];
    results.forEach(function (r, i) {
      if (r.status === 'fulfilled') records.push(r.value);
      else failed.push(fs[i].name);
    });
    if (failed.length) {
      var big = fs.some(function (file: File) {
        return file.size > 20 * 1024 * 1024;
      });
      toast('Không tải được ' + failed.join(', ') + (big ? ' · tối đa 20 MB mỗi ảnh' : ''));
    }
    if (!records.length) return;
    f.st.images.push.apply(f.st.images, records);
    touch(f.p);
    logA('Tải ' + records.length + ' tệp cho mẫu <b>' + esc(f.s.code) + '</b>', f.p.id);
    save();
    render();
  });
});

register('rmImg', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  e.stopPropagation();
  (async function () {
    var ik = Number(b.dataset.k),
      old = f.st.images.splice(ik, 1)[0],
      isid = f.st.id;
    removeFileLater(old);
    if (old && old.id)
      pushUndo('Đã gỡ tệp ' + (old.name || ''), function () {
        var fs4 = findStep(isid);
        if (!fs4 || !restoreFile(old)) return false;
        fs4.st.images.splice(Math.min(ik, fs4.st.images.length), 0, old);
        touch(fs4.p);
        return true;
      });
    if (saveT) clearTimeout(saveT);
    STORE.save(S);
    render();
    if (old && old.id) {
      if (await STORE.flush()) commitFileRemove(old.id);
      else delete delFiles[old.id];
    }
  })();
});

register('view', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var list = f.st.images,
    k = Number(b.dataset.k),
    im = list[k],
    dir = b.dataset.nav;
  var nav = function (d: number, label: string, icon: string) {
    return (
      '<button type="button" class="btn sm icon" data-act="view" data-nav="' +
      d +
      '" data-step="' +
      esc(f.st.id) +
      '" data-k="' +
      ((k + d + list.length) % list.length) +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '"><svg class="i"><use href="#i-' +
      icon +
      '"/></svg></button>'
    );
  };
  openDlg(
    dhead(esc(f.s.code) + ' · Hình ảnh', esc(im.name)) +
      '<div class="db">' +
      (list.length > 1
        ? '<div class="lb-nav">' +
          nav(-1, 'Ảnh trước', 'left') +
          '<span>' +
          (k + 1) +
          '/' +
          list.length +
          '</span>' +
          nav(1, 'Ảnh sau', 'right') +
          '</div>'
        : '') +
      (im.src
        ? '<img src="' +
          esc(im.src) +
          '" alt="" style="max-width:100%;border-radius:8px;display:block;margin:0 auto">'
        : '<a class="btn" href="' + STORE.url(im.id) + '">Tải tệp</a>') +
      '</div>',
  );
  $('dlg').parentNode.classList.add('lightbox');
  // openDlg has nothing to focus here; keep the keyboard on the button that was used.
  if (dir) ($('dlg').querySelector('[data-nav="' + dir + '"]') as HTMLElement).focus();
});

document.addEventListener('keydown', function (e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if (!$('scrim').classList.contains('on') || !$('scrim').classList.contains('lightbox')) return;
  var go = $('dlg').querySelector(
    '[data-nav="' + (e.key === 'ArrowLeft' ? -1 : 1) + '"]',
  ) as HTMLElement | null;
  if (!go) return;
  e.preventDefault();
  go.click();
});

register('cond', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  condDlg(sid as string);
});

register('res', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  resDlg(sid as string);
});

register('clearCond', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  f.st.cond = {};
  closeDlg();
});

register('clearRes', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  f.st.res = {};
  closeDlg();
});

register('applyY', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var v = $('ySug').dataset.v;
  if (v) {
    f.st.res.yield = v;
    $('yIn').value = v;
    save();
  }
});

/* A sample is present only at the steps it reached (D-61, D-62): an absent trial keeps its data (flag `skip`) and is brought in from the step header. */
function setSkip(stepId: string, skip: boolean): boolean {
  const f = findStep(stepId);
  if (!f) return false;
  if (skip && trialProgress([f.s]).total <= 1) {
    toast('Mẫu phải còn ít nhất một bước');
    return false;
  }
  if (skip) f.st.skip = true;
  else delete f.st.skip;
  touch(f.p);
  logA(
    (skip ? 'Bỏ mẫu <b>' : 'Đem mẫu <b>') +
      esc(f.s.code) +
      '</b>' +
      (skip ? ' khỏi bước ' : ' vào bước ') +
      (f.s.steps.indexOf(f.st) + 1),
    f.p.id,
  );
  save();
  render();
  return true;
}

register('skipStep', (ctx) => {
  const { b } = ctx;
  const f = findStep(b.dataset.step as string);
  if (!f || !setSkip(b.dataset.step as string, true)) return;
  const id = b.dataset.step as string;
  pushUndo('Đã bỏ mẫu ' + f.s.code + ' khỏi bước ' + (f.s.steps.indexOf(f.st) + 1), () =>
    setSkip(id, false),
  );
});

register('unskipStep', (ctx) => {
  setSkip(ctx.b.dataset.step as string, false);
});

register('stepRestore', (ctx) => {
  const { b, p } = ctx;
  const pr = p.processes.filter((x: any) => x.id === b.dataset.proc)[0];
  const k = Number(b.dataset.k);
  const items = p.samples
    .filter((s: any) => s.processId === pr.id && s.steps[k] && !isPresent(s.steps[k]))
    .map((s: any) => ({
      label: 'Đem ' + s.code + ' vào bước này',
      icon: 'i-plus',
      act: 'unskipStep',
      data: { step: s.steps[k].id },
    }));
  const r = b.getBoundingClientRect();
  openContextMenu(items, r.left, r.bottom + 4, { opener: b as HTMLElement });
});
