import { register } from '.';
import type { Sample, TrialStep } from '../../../lib/workspace-types';
import { touch } from '../../core/tree';
import { openContextMenu } from '../../../ui/context-menu';
import { toast } from '../../core/feedback';
import { S, logA, save } from '../../core/state';
import { $, esc } from '../../core/util';
import { render } from '../../core/render';
import { closeDlg } from '../../dialogs/dialogs';
import { procById, procSamples } from '../../project/process';
import { isPin, outCfg, outCsv, pinDlg } from '../../project/output';
import { grpAllKeys, grpExpandAll, grpCollapseAll } from '../../project/group-collapse';
import { setSampleMode, toggleSample, viewMode } from '../../project/sample-view';
import { csv, dl } from '../../export/export-io';
import { grpCollapsed, grpSet } from '../../project/project';
import { isPresent } from '../../../lib/trial-progress';

register('pin', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (f) pinDlg(sid as string);
});

register('pinQuick', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (f) {
    f.st.out = {
      on: true,
      f: { res: 1, cond: 1, chems: 1, img: 1, note: 1, proc: 0 },
      memo: (f.st.out && f.st.out.memo) || '',
      t: Date.now(),
    };
    logA(
      'Ghim <b>' + esc(f.s.code) + ' · bước ' + (f.s.steps.indexOf(f.st) + 1) + '</b> sang Output',
      f.p.id,
    );
    touch(f.p);
    save();
    render();
    toast('Đã ghim sang Output');
  }
});

register('pinSave', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (!f) return;
  var pfd: any = {};
  document.querySelectorAll<HTMLInputElement>('[data-pinf]').forEach(function (c) {
    pfd[c.dataset.pinf as string] = c.checked ? 1 : 0;
  });
  var pwas = isPin(f.st);
  f.st.out = {
    on: true,
    f: pfd,
    memo: (($('pinMemo') as HTMLTextAreaElement).value || '').trim().slice(0, 500),
    t: (pwas && f.st.out.t) || Date.now(),
  };
  if (!pwas)
    logA(
      'Ghim <b>' + esc(f.s.code) + ' · bước ' + (f.s.steps.indexOf(f.st) + 1) + '</b> sang Output',
      f.p.id,
    );
  touch(f.p);
  save();
  closeDlg();
  render();
  toast(pwas ? 'Đã cập nhật mục ghim' : 'Đã ghim sang Output');
});

register('pinOff', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (f && f.st.out) {
    f.st.out.on = false;
    touch(f.p);
    save();
  }
  closeDlg();
  render();
  toast('Đã bỏ ghim');
});

register('outSel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    S.open.outSel = S.open.outSel || {};
    S.open.outSel[p.id] = b.dataset.k;
    save();
    render();
  }
});

register('outMode', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    p.outCfg = { ...outCfg(p), mode: b.dataset.k === 'pin' ? 'pin' : 'all' };
    save();
    render();
  }
});

register('outCol', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    var cfg = outCfg(p),
      occ = cfg.cols,
      ok = b.dataset.k as string;
    if (ok in occ) {
      occ[ok] = occ[ok] ? 0 : 1;
      p.outCfg = cfg;
      save();
      render();
    }
  }
});

register('outCsv', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p)
    dl(
      (p.name || 'project').replace(/[^\w\-]+/g, '_') + '_output.csv',
      '\ufeff' + outCsv(p),
      'text/csv',
    );
});

register('wsMode', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (!p) return;
  setSampleMode(p.id, b.dataset.k === 'sample');
  // "Theo mẫu" is this person's view only, so nothing is saved for it.
  if (b.dataset.k !== 'sample') {
    S.open.wsView = b.dataset.k === 'sum' ? 'sum' : 'full';
    save();
  }
  render();
});

register('svToggle', (ctx) => {
  const { b, p } = ctx;
  if (!p) return;
  const sid = b.dataset.sample || '';
  toggleSample(p.id, sid);
  render();
  document
    .querySelector<HTMLElement>(`[data-act="svToggle"][data-sample="${CSS.escape(sid)}"]`)
    ?.focus({ preventScroll: true });
});

register('grpDone', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
    var gpr = p && procById(p, b.dataset.proc),
      gk2 = Number(b.dataset.k);
    if (!gpr || !(gk2 >= 0)) return;
    var gst = procSamples(p, gpr)
      .map(function (s: Sample) {
        return s.steps[gk2];
      })
      .filter(isPresent);
    if (!gst.length) return;
    var gall = gst.every(function (x: TrialStep) {
        return x.done;
      }),
      gnow = Date.now();
    gst.forEach(function (x: TrialStep) {
      x.done = gall ? 0 : x.done || gnow;
    });
    touch(p);
    logA(
      (gall ? 'Bỏ hoàn thành cả bước ' : 'Hoàn thành cả bước ') +
        (gk2 + 1) +
        ' của <b>' +
        esc(gpr.name) +
        '</b>',
      p.id,
    );
    save();
    render();
    toast(gall ? 'Đã bỏ hoàn thành bước ' + (gk2 + 1) : 'Đã hoàn thành bước ' + (gk2 + 1));
    return;
  }
});

register('wsMore', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    var wmr = b.getBoundingClientRect(),
      wga = grpAllKeys(p),
      wgc = grpCollapsed(p.id).filter(function (k) {
        return wga.indexOf(k) > -1;
      }).length;
    openContextMenu(
      [
        // "Theo mẫu" has no step groups to open or close.
        ...(viewMode(p) === 'sample'
          ? []
          : [
              { label: 'Mở rộng', icon: 'i-expand', act: 'grpExpandAll', disabled: !wgc },
              {
                label: 'Thu nhỏ',
                icon: 'i-collapse',
                act: 'grpCollapseAll',
                disabled: wgc >= wga.length,
              },
              { separator: true },
            ]),
        { label: 'Xuất CSV', icon: 'i-down', act: 'csv' },
        { label: 'Xuất Excel', icon: 'i-down', act: 'xlsx' },
      ],
      wmr.right - 160,
      wmr.bottom + 4,
      { label: 'Thêm', opener: b as HTMLElement },
    );
  }
});

register('grpCollapseAll', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    grpCollapseAll(p);
    render();
  }
});

register('grpExpandAll', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if (p) {
    grpExpandAll(p.id);
    S.open.wsView = 'full';
    save();
    render();
  }
});

register('grpToggle', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  var gx = Number(b.dataset.gi),
    gl = grpCollapsed(p.id),
    gk = gl.indexOf(gx);
  if (gk > -1) gl.splice(gk, 1);
  else gl.push(gx);
  grpSet(p.id, gl);
  render();
});
