import { register } from '.';
import type { FreeFlow, Process, ProcessStep, Sample } from '../../../lib/workspace-types';
import { trashDelete } from '../../trash/trash-ops';
import {
  setProcAsk,
  setStCtx,
  STPAL,
  breakdown,
  newProc,
  procById,
  procRestore,
  procSamples,
  procSel,
  procSelMem,
  procSnap,
  stColClose,
  stColorOf,
  stCtx,
} from '../../project/process';
import { findP, findStep, touch } from '../../core/tree';
import { openContextMenu } from '../../../ui/context-menu';
import {
  commitFileRemove,
  delFiles,
  pushUndo,
  removeFileLater,
  restoreFile,
  toast,
} from '../../core/feedback';
import { S, STORE, chem, logA, save, saveT, step } from '../../core/state';
import { $, esc, uid } from '../../core/util';
import { render } from '../../core/render';
import { wsDock } from '../../project/process-view';
import { assigneesOf } from '../../../lib/task-status';
import { flowSelMem, hasFlow, procView } from '../../project/flows';
import { flowFromSteps, stepsFromFlow } from '../../../flowchart/model';
import { IMP, impApply, impDlg, impOpen } from '../../dialogs/import-doc';
import { choose } from '../events-input';

register('stColor', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p) return;
    var scp = procById(p, b.dataset.proc),
      sck = Number(b.dataset.k);
    if (!scp || !scp.steps[sck]) return;
    var scw =
      !!document.getElementById('stpop') && stCtx && stCtx.proc === scp.id && stCtx.k === sck;
    stColClose();
    if (scw) return;
    setStCtx({ pid: p.id, proc: scp.id, k: sck });
    var scr = b.getBoundingClientRect(),
      scd = document.createElement('div'),
      sccur = stColorOf(scp, sck);
    scd.id = 'stpop';
    scd.className = 'stpop';
    scd.setAttribute('role', 'dialog');
    scd.setAttribute('aria-label', 'Màu của bước ' + (sck + 1));
    scd.style.left = Math.max(8, Math.min(scr.left, innerWidth - 252)) + 'px';
    scd.style.top = scr.bottom + 6 + 'px';
    scd.innerHTML =
      '<div class="spg">' +
      STPAL.map(function (c) {
        return (
          '<button type="button" class="spc' +
          (c.toLowerCase() === sccur.toLowerCase() ? ' on' : '') +
          '" data-act="stColorSet" data-c="' +
          c +
          '" style="background:' +
          c +
          '" aria-label="' +
          c +
          '"></button>'
        );
      }).join('') +
      '<label class="spc spcu" title="Tự chọn" aria-label="Tự chọn"><input type="color" id="stcustom" value="' +
      sccur +
      '"></label></div><button type="button" class="btn sm" data-act="stColorSet" data-c="">Mặc định</button>';
    document.body.appendChild(scd);
    return;
  }
});

register('stColorSet', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!stCtx) return;
    var sq = findP(stCtx.pid),
      sr = sq && procById(sq, stCtx.proc),
      ss = sr && sr.steps[stCtx.k];
    if (!sq || !ss) return;
    var sv = b.dataset.c || '';
    ss.color = /^#[0-9a-f]{6}$/i.test(sv) ? sv : '';
    touch(sq);
    save();
    stColClose();
    render();
    return;
  }
});

register('procMenu', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    var pmr = b.getBoundingClientRect(),
      pcur = procSel(p).id;
    openContextMenu(
      p.processes.map(function (x: Process) {
        return {
          label: x.name + ' · ' + x.steps.length + ' bước',
          icon: x.id === pcur ? 'i-ok' : undefined,
          act: 'procPick',
          data: { proc: x.id },
        };
      }),
      pmr.left,
      pmr.bottom + 4,
      { label: 'Chọn quy trình', opener: b as HTMLElement },
    );
    var pmenu = document.querySelector<HTMLElement>('.ctxmenu');
    if (pmenu) pmenu.style.minWidth = pmr.width + 'px';
  }
});

register('procPick', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    procSelMem[p.id] = b.dataset.proc as string;
    setProcAsk(null);
    render();
  }
});

register('procClone', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p) return;
    var cs0 = procSel(p),
      cn = newProc(
        cs0.name + ' (bản sao)',
        cs0.steps.map(function (x: ProcessStep) {
          return {
            id: uid(),
            title: x.title,
            detail: x.detail || '',
            assigneeIds: assigneesOf(x).slice(),
            due: null,
            taskNote: x.taskNote || '',
            color: x.color || '',
          };
        }),
      );
    cn.baseId = cs0.id;
    cn.note = cs0.note || '';
    p.processes.push(cn);
    procSelMem[p.id] = cn.id;
    touch(p);
    logA('Nhân bản quy trình <b>' + esc(cs0.name) + '</b>', p.id);
    var cpx = p.id,
      cid = cn.id;
    pushUndo('Đã nhân bản quy trình', function () {
      var q = findP(cpx);
      if (!q) return false;
      var k = q.processes.findIndex(function (x) {
        return x.id === cid;
      });
      if (k < 0) return false;
      q.processes.splice(k, 1);
      delete procSelMem[q.id];
      return true;
    });
    save();
    render();
    return;
  }
});

register('procDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p) return;
    var dp = procById(p, b.dataset.proc);
    if (!dp) return;
    var du = procSamples(p, dp).length;
    if (p.processes.length < 2) {
      toast('Dự án cần ít nhất một quy trình');
      return;
    }
    if (du) {
      toast('Quy trình còn ' + du + ' mẫu. Xóa hoặc chuyển các mẫu trước');
      return;
    }
    delete procSelMem[p.id];
    trashDelete(
      p,
      { kind: 'procedure', id: dp.id },
      'Đã xóa quy trình ' + dp.name,
      'Xóa quy trình <b>' + esc(dp.name) + '</b> (vào thùng rác)',
    );
    save();
    render();
    return;
  }
});

register('flowPick', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    flowSelMem[p.id] = b.dataset.fid as string;
    render();
  }
});

register('flowNew', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p) return;
    var nf = { id: uid(), name: 'Sơ đồ ' + (p.flows.length + 1) };
    p.flows.push(nf);
    flowSelMem[p.id] = nf.id;
    touch(p);
    logA('Thêm sơ đồ <b>' + esc(nf.name) + '</b>', p.id);
    var nfp = p.id;
    pushUndo('Đã thêm sơ đồ ' + nf.name, function () {
      var q = findP(nfp);
      if (!q) return false;
      q.flows = q.flows.filter(function (x) {
        return x.id !== nf.id;
      });
      return true;
    });
    save();
    render();
    return;
  }
});

register('flowDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    if (!p) return;
    var df = p.flows.filter(function (x: FreeFlow) {
      return x.id === b.dataset.fid;
    })[0];
    if (!df) return;
    delete flowSelMem[p.id];
    trashDelete(
      p,
      { kind: 'flow', id: df.id },
      'Đã xóa sơ đồ ' + df.name,
      'Xóa sơ đồ <b>' + esc(df.name) + '</b> (vào thùng rác)',
    );
    save();
    render();
    return;
  }
});

register('procView', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  procView[p.id] = b.dataset.v;
  render();
});

register('flowFromSteps', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var fpr = procById(p, b.dataset.proc);
    if (!fpr) return;
    var oldF = fpr.flow ? JSON.parse(JSON.stringify(fpr.flow)) : null,
      fpx = p.id,
      fprid = fpr.id;
    fpr.flow = flowFromSteps(fpr.steps);
    touch(p);
    logA('Tạo sơ đồ từ các bước của quy trình <b>' + esc(fpr.name) + '</b>', p.id);
    pushUndo('Đã tạo sơ đồ từ các bước', function () {
      var q = findP(fpx),
        r = q && procById(q, fprid);
      if (!q || !r) return false;
      if (oldF) r.flow = oldF;
      else delete r.flow;
      touch(q);
      return true;
    });
    save();
    render();
    return;
  }
});

register('flowToSteps', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var tpr = procById(p, b.dataset.proc);
    if (!tpr || !hasFlow(tpr)) return;
    var tids = tpr.steps.map(function (x: ProcessStep) {
        return x.id;
      }),
      trows = stepsFromFlow(tpr.flow)
        .filter(function (x) {
          return !x.stepId || tids.indexOf(x.stepId) < 0;
        })
        .map(function (x) {
          return { t: x.title, d: x.params, n: x.nodeId };
        });
    if (!trows.length) {
      toast('Mọi hộp bước trong sơ đồ đã gắn với một bước.');
      return;
    }
    impOpen(tpr.id, 'review', '', trows);
    return;
  }
});

register('impFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var fi = document.querySelector('input[data-impfile]') as HTMLInputElement;
    if (fi) {
      fi.dataset.proc = b.dataset.proc;
      fi.value = '';
      fi.click();
    }
    return;
  }
});

register('impPaste', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  impOpen(b.dataset.proc as string, 'paste');
});

register('impParse', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var ta1 = $('dlg').querySelector('textarea[data-imptext]') as HTMLTextAreaElement;
    var br = breakdown(ta1 ? ta1.value : '');
    IMP.text = ta1 ? ta1.value : '';
    IMP.rows = br.map(function (x: { t: string; d?: string }) {
      return { t: x.t, d: x.d || '' };
    });
    IMP.stage = 'review';
    impDlg();
    return;
  }
});

register('impBack', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  IMP.stage = 'paste';
  impDlg();
});

register('impDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  IMP.rows.splice(Number(b.dataset.i), 1);
  impDlg();
});

register('impMerge', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var mj0 = Number(b.dataset.i),
      a0 = IMP.rows[mj0 - 1],
      b0 = IMP.rows[mj0];
    a0.d = [a0.d, b0.t, b0.d].filter(Boolean).join('\n');
    IMP.rows.splice(mj0, 1);
    impDlg();
    return;
  }
});

register('impApply', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  impApply();
});

register('pstepAdd', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var pa = p && procById(p, b.dataset.proc);
    if (!pa) return;
    var asn = procSnap(p, pa),
      apx = p.id,
      aid = pa.id;
    pa.steps.push({ id: uid(), title: '', assigneeIds: [], due: null, taskNote: '' });
    procSamples(p, pa).forEach(function (sm: Sample) {
      sm.steps.push(step({ chems: [chem('', '', 'g')], skip: true }));
    });
    touch(p);
    logA('Thêm bước ' + pa.steps.length + ' vào quy trình <b>' + esc(pa.name) + '</b>', p.id);
    pushUndo('Đã thêm bước ' + pa.steps.length, function () {
      return procRestore(apx, aid, asn);
    });
    save();
    render();
    return;
  }
});

register(['pstepUp', 'pstepDown'], (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var pm = p && procById(p, b.dataset.proc);
    if (!pm) return;
    var mi = pm.steps.findIndex(function (x: ProcessStep) {
        return x.id === b.dataset.ps;
      }),
      mj = a === 'pstepUp' ? mi - 1 : mi + 1;
    if (mi < 0 || mj < 0 || mj >= pm.steps.length) return;
    var msn = procSnap(p, pm),
      mpx = p.id,
      mid = pm.id;
    var swap = function (arr: unknown[]) {
      var t = arr[mi];
      arr[mi] = arr[mj];
      arr[mj] = t;
    };
    swap(pm.steps);
    procSamples(p, pm).forEach(function (sm: Sample) {
      if (sm.steps[mi] && sm.steps[mj]) swap(sm.steps);
    });
    touch(p);
    logA('Đổi thứ tự bước trong quy trình <b>' + esc(pm.name) + '</b>', p.id);
    pushUndo('Đã đổi thứ tự bước', function () {
      return procRestore(mpx, mid, msn);
    });
    save();
    render();
    return;
  }
});

register('pstepDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  setProcAsk({ proc: b.dataset.proc as string, ps: b.dataset.ps as string });
  render();
});

register('pstepDelNo', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  setProcAsk(null);
  render();
});

register('pstepDelOk', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    setProcAsk(null);
    var pd = p && procById(p, b.dataset.proc);
    if (!pd || pd.steps.length < 2) return;
    var di = pd.steps.findIndex(function (x: ProcessStep) {
      return x.id === b.dataset.ps;
    });
    if (di < 0) return;
    trashDelete(
      p,
      { kind: 'pstep', id: pd.steps[di].id, procId: pd.id },
      'Đã xóa bước ' + (di + 1),
      'Xóa bước ' + (di + 1) + ' khỏi quy trình <b>' + esc(pd.name) + '</b> (vào thùng rác)',
    );
    save();
    render();
    return;
  }
});

register('procRmSrc', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var rq = p && procById(p, b.dataset.proc);
    if (rq) {
      delete rq.srcName;
      touch(p);
      save();
      render();
    }
    return;
  }
});

register('wsToggle', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  S.open.wspPos = wsDock() === 'hide' ? 'left' : 'hide';
  save();
  render();
});

register('procFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  choose('', false, async function (fs: File[]) {
    try {
      var rec = await STORE.upload(fs[0]);
      f.st.procFile = rec;
      touch(f.p);
      save();
      render();
    } catch (error) {
      toast('Upload thất bại: ' + (error as Error).message);
    }
  });
});

register('rmProcFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  (async function () {
    var old = f.st.procFile,
      psid = f.st.id;
    f.st.procFile = null;
    removeFileLater(old);
    if (old && old.id)
      pushUndo('Đã gỡ tệp quy trình ' + (old.name || ''), function () {
        var fs3 = findStep(psid);
        if (!fs3 || !restoreFile(old)) return false;
        fs3.st.procFile = old;
        touch(fs3.p);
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

register('wsDock', (ctx) => {
  const { b } = ctx;
  const r = b.getBoundingClientRect(),
    cur = wsDock();
  const item = (label: string, dock: string) => ({
    label,
    icon: cur === dock ? 'i-ok' : undefined,
    act: 'wsDockSet',
    data: { dock },
  });
  openContextMenu(
    [
      item('Bên trái', 'left'),
      item('Phía trên', 'top'),
      item('Bên phải', 'right'),
      { separator: true },
      item('Ẩn quy trình', 'hide'),
    ],
    Math.max(8, r.right - 160),
    r.bottom + 4,
    { label: 'Vị trí quy trình', opener: b as HTMLElement },
  );
});

register('wsTools', () => {
  S.open.wsTools = !S.open.wsTools;
  render();
  if (S.open.wsTools) (document.querySelector('#wsTray button') as HTMLElement | null)?.focus();
});

register('wsCol', (ctx) => {
  const k = ctx.b.dataset.col || '';
  const off = new Set<string>(Array.isArray(S.open.wsHide) ? S.open.wsHide : []);
  if (off.has(k)) off.delete(k);
  else off.add(k);
  S.open.wsHide = [...off];
  save();
  render();
});

register('wsDense', (ctx) => {
  S.open.wsDense = ctx.b.dataset.v === '1';
  save();
  render();
});

register('wsZoom', (ctx) => {
  const d = Number(ctx.b.dataset.d),
    cur = Number(S.open.wsZoom) || 100;
  S.open.wsZoom = d === 0 ? 100 : Math.min(200, Math.max(60, cur + d * 10));
  save();
  render();
});

register('wsDockSet', (ctx) => {
  const d = ctx.b.dataset.dock;
  S.open.wspPos = d === 'top' || d === 'right' || d === 'left' ? d : 'hide';
  save();
  render();
});
