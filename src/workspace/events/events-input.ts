import { setFieldValue } from '../../lib/step-fields';
import { markFieldInput } from '../project/field-cells';
import { S, chem, logA, save, step } from '../core/state';
import type { Project, ProcessStep, Sample } from '../../lib/workspace-types';
import { render } from '../core/render';
import { route } from '../core/route';
import { chartEvents } from '../calc/chart';
import { xEvents } from '../export/export-io';
import { all, findP, findStep, pathOf, setStatus, touch, walk } from '../core/tree';
import { $, esc, setPath, today, uid } from '../core/util';
import { sugY } from '../dialogs/dialogs';
import { autoYield } from '../../lib/yield';
import { breakdown, ownerName, procById, procSel, stColClose, stCtx } from '../project/process';
import { IMP, impOpen, readProc } from '../dialogs/import-doc';
import { renderTree } from '../shell/sidebar';
import { crumb } from '../shell/topbar';
import { calcEvents } from '../calc/calc';
import { toast } from '../core/feedback';
import { taskCount, taskDlg } from '../project/task-ui';
import { assignAll, assignStep } from '../project/task-assign';
import '../project/chem-picker';
import { installPasteGrid } from '../samples/paste-grid-ui';
/* ---------- events ---------- */
/* Numeric fields (inputmode decimal) accept digits, one decimal separator and a leading minus only. Capture phase: runs before every other input handler, so stored values are already clean. */
document.addEventListener(
  'input',
  function (e) {
    var t = e.target as HTMLInputElement;
    if (!t || !t.getAttribute || t.getAttribute('inputmode') !== 'decimal') return;
    var raw = t.value,
      cl = raw
        .replace(/[^0-9.,-]/g, '')
        .replace(/(?!^)-/g, '')
        .replace(/([.,])(.*)$/, function (_m, d, r) {
          return d + r.replace(/[.,]/g, '');
        });
    if (cl !== raw) {
      var cp = (t.selectionStart || raw.length) - (raw.length - cl.length);
      t.value = cl;
      try {
        t.setSelectionRange(cp, cp);
      } catch (_e) {}
    }
  },
  true,
);
document.addEventListener('input', function (e) {
  var tc = e.target as HTMLTextAreaElement;
  if (tc && tc.dataset && tc.dataset.tkcount) {
    taskCount(tc);
    return;
  }
});
document.addEventListener('input', function (e) {
  var t = e.target as HTMLInputElement;
  const listQ =
    t.dataset?.archq !== undefined ? 'archq' : t.dataset?.trashq !== undefined ? 'trashq' : '';
  if (listQ) {
    if (listQ === 'archq') S.open.archQ = t.value;
    else S.open.trashQ = t.value;
    var pos = t.selectionStart;
    render();
    var n = document.querySelector<HTMLInputElement>('[data-' + listQ + ']');
    if (n) {
      n.focus();
      n.setSelectionRange(pos, pos);
    }
    return;
  }
  if (route.v === 'chart' && chartEvents(e)) return;
  if (route.v === 'export' && xEvents(e)) return;
  if (t.dataset.step && t.dataset.field) {
    const at = findStep(t.dataset.step);
    if (!at || !setFieldValue(at.st, t.dataset.field, t.value)) return;
    markFieldInput(t as HTMLInputElement);
    at.st.upd = Date.now();
    touch(at.p);
    save();
    return;
  }
  if (t.dataset.step && t.dataset.path) {
    var f = findStep(t.dataset.step);
    if (!f) return;
    setPath(f.st, t.dataset.path, t.value);
    var cm = /^cond\.conc\.(.+)\.v$/.exec(t.dataset.path);
    if (cm) {
      var cx = f.st.cond.conc[cm[1]];
      if (cx.u == null) cx.u = 'M';
    }
    var dm = /^(cond\.(temp|time|pres|stir)|res\.m[01])\.v$/.exec(t.dataset.path);
    if (dm) {
      var dp = dm[1].split('.'),
        dx = (f.st as any)[dp[0]][dp[1]];
      if (dx && dx.u == null)
        dx.u = { temp: '°C', time: 'min', pres: 'atm', stir: 'rpm', m0: 'g', m1: 'g' }[dp[1]];
    }
    if (t.dataset.path === 'res.yield') delete f.st.res.yAuto;
    if (/^res\.m[01]\./.test(t.dataset.path)) autoYield(f.st.res);
    if (t.dataset.path !== 'date') f.st.upd = Date.now();
    touch(f.p);
    save();
    if (/^res\.(m|y)/.test(t.dataset.path)) sugY(t.dataset.step);
    return;
  }
  if (t.dataset.sample) {
    walk(S.projects, function (p) {
      p.samples.forEach(function (s) {
        if (s.id === t.dataset.sample) {
          s.code = t.value;
          touch(p);
        }
      });
    });
    save();
    return;
  }
  if (t.dataset.fname) {
    var fp = findP(route.id),
      ff =
        fp &&
        fp.flows.filter(function (x) {
          return x.id === t.dataset.fname;
        })[0];
    if (fp && ff) {
      ff.name = t.value;
      touch(fp);
      save();
    }
    return;
  }
  if (t.dataset.pname) {
    var qp = findP(route.id),
      qr = qp && procById(qp, t.dataset.pname);
    if (qp && qr) {
      qr.name = t.value;
      touch(qp);
      save();
    }
    return;
  }
  if (t.dataset.impt !== undefined && IMP) {
    IMP.rows[+t.dataset.impt].t = t.value;
    return;
  }
  if (t.dataset.impd !== undefined && IMP) {
    IMP.rows[+t.dataset.impd].d = t.value;
    return;
  }
  if (t.dataset.imptext !== undefined && IMP) {
    IMP.text = t.value;
    return;
  }
  if (t.dataset.pdetail) {
    var dp0 = findP(route.id),
      dr0 = dp0 && procById(dp0, t.dataset.proc),
      ds0 =
        dr0 &&
        dr0.steps.filter(function (x: ProcessStep) {
          return x.id === t.dataset.pdetail;
        })[0];
    if (dp0 && ds0) {
      ds0.detail = t.value;
      touch(dp0);
      save();
    }
    return;
  }
  if (t.dataset.pnote) {
    var np = findP(route.id),
      nq = np && procById(np, t.dataset.pnote);
    if (np && nq) {
      nq.note = t.value.slice(0, 4000);
      touch(np);
      save();
    }
    return;
  }
  if (t.dataset.ptitle) {
    var tp = findP(route.id),
      tr0 = tp && procById(tp, t.dataset.proc),
      ts =
        tr0 &&
        tr0.steps.filter(function (x: ProcessStep) {
          return x.id === t.dataset.ptitle;
        })[0];
    if (tp && ts) {
      ts.title = t.value;
      touch(tp);
      save();
    }
    return;
  }
  if (t.id === 'ptitle') {
    var p = findP(route.id);
    if (!p) return;
    p.name = t.value;
    touch(p);
    save();
    renderTree();
    crumb(
      ['Dự án'].concat(
        pathOf(p.id).map(function (x) {
          return x.name;
        }),
      ),
    );
    return;
  }
  if (route.v === 'calc') calcEvents(e);
});
document.addEventListener('change', function (e) {
  var t = e.target as HTMLInputElement;
  if (route.v === 'chart' || route.v === 'export') return;
  if (t.dataset.step && t.dataset.path && t.tagName === 'SELECT') {
    var f = findStep(t.dataset.step);
    if (!f) return;
    setPath(f.st, t.dataset.path, t.value);
    if (/^res\.m[01]\./.test(t.dataset.path)) autoYield(f.st.res);
    f.st.upd = Date.now();
    save();
    sugY(t.dataset.step);
    return;
  }

  if (t.dataset.tkall || t.dataset.tkstepwho) {
    const ap = findP(route.id);
    if (ap && t.dataset.tkall) void assignAll(ap, t.dataset.tkall, t.value);
    else if (ap && t.value === '+') {
      // The list goes back to who holds the step until the dialog is saved.
      const { proc = '', tkstepwho = '' } = t.dataset;
      render();
      taskDlg(ap, proc, tkstepwho);
    } else if (ap) assignStep(ap, t.dataset.proc || '', t.dataset.tkstepwho || '', t.value);
    return;
  }
  if (t.dataset.impmode && IMP) {
    IMP.mode = t.dataset.impmode;
    return;
  }
  if (t.dataset.impfile !== undefined && t.files && t.files[0]) {
    var imf = t.files[0],
      imp = t.dataset.proc as string;
    readProc(imf).then(
      function (tx) {
        impOpen(
          imp,
          'review',
          tx,
          breakdown(tx).map(function (x: { t: string; d?: string }) {
            return { t: x.t, d: x.d || '' };
          }),
        );
        if (IMP) IMP.file = imf.name;
      },
      function () {
        toast('Chỉ hỗ trợ .docx, .txt, .md, .csv');
      },
    );
    return;
  }
  if (t.id === 'pstatus') {
    var p = findP(route.id);
    if (!p) return;
    setStatus(p, t.value);
    touch(p);
    logA(
      (t.value === 'done' ? 'Đánh dấu hoàn thành ' : 'Mở lại ') + '<b>' + esc(p.name) + '</b>',
      p.id,
    );
    save();
    renderTree();
    return;
  }
  if (route.v === 'calc') calcEvents(e);
});

document.addEventListener('change', function (e) {
  var t = e.target as HTMLInputElement;
  if (!t || t.id !== 'stcustom' || !stCtx) return;
  var q = findP(stCtx.pid),
    r = q && procById(q, stCtx.proc),
    s = r && r.steps[stCtx.k];
  if (!q || !s || !/^#[0-9a-f]{6}$/i.test(t.value)) return;
  s.color = t.value;
  touch(q);
  save();
  stColClose();
  render();
});
document.addEventListener(
  'click',
  function (e) {
    if (
      document.getElementById('stpop') &&
      !(e.target as HTMLElement).closest('#stpop,[data-act="stColor"]')
    )
      stColClose();
  },
  true,
);
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') stColClose();
});
/* Khay Tùy chỉnh là danh sách nổi: bấm ra ngoài hoặc Esc thì đóng, không vẽ lại bảng để không mất con trỏ trong ô vừa bấm. */
function wsTrayClose(focusBtn?: boolean) {
  var t = document.getElementById('wsTray');
  if (!t) return;
  S.open.wsTools = false;
  var b = document.querySelector<HTMLElement>('[data-act="wsTools"]');
  t.remove();
  if (b) {
    b.setAttribute('aria-expanded', 'false');
    if (focusBtn) b.focus();
  }
}
document.addEventListener(
  'click',
  function (e) {
    if (
      document.getElementById('wsTray') &&
      !(e.target as HTMLElement).closest('#wsTray,[data-act="wsTools"]')
    )
      wsTrayClose();
  },
  true,
);
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.getElementById('wsTray')) wsTrayClose(true);
});
addEventListener('routechange', stColClose);
var pick: { cb: ((fs: File[]) => void) | null } = { cb: null };
$('filePick').addEventListener('change', function (this: HTMLInputElement) {
  var fs = Array.prototype.slice.call(this.files);
  this.value = '';
  if (pick.cb && fs.length) pick.cb(fs);
});
function choose(accept: string, multi: boolean, cb: (fs: File[]) => void) {
  var f = $('filePick');
  f.accept = accept || '';
  f.multiple = !!multi;
  pick.cb = cb;
  f.click();
}
function thumb(file: File, cb: (url: string | null) => void) {
  if (!/^image\//.test(file.type)) {
    cb(null);
    return;
  }
  var r = new FileReader();
  r.onload = function () {
    var im = new Image();
    im.onload = function () {
      var s = Math.min(1, 360 / Math.max(im.width, im.height)),
        c = document.createElement('canvas');
      c.width = Math.round(im.width * s);
      c.height = Math.round(im.height * s);
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
      try {
        cb(c.toDataURL('image/jpeg', 0.82));
      } catch (e) {
        cb(null);
      }
    };
    im.onerror = function () {
      cb(null);
    };
    im.src = String(r.result);
  };
  r.readAsDataURL(file);
}

/* A sample belongs to one step (D-62): it is created at step k only; the other trials exist with `skip` so they can be brought in later. */
function newSample(p: Project, k = 0) {
  var used = p.samples.map(function (s: Sample) {
    return s.code;
  });
  /* codes are per project: a gap left by a deleted sample is reused */ var L =
    p.samples[0] && /^[A-Z]/.test(p.samples[0].code)
      ? p.samples[0].code[0]
      : String.fromCharCode(65 + (all().indexOf(p) % 26));
  var n = 1;
  while (used.indexOf(L + n) > -1) n++;
  var pr = procSel(p);
  return {
    id: uid(),
    code: L + n,
    date: today(0),
    processId: pr.id,
    steps: pr.steps.map(function (_: ProcessStep, i: number) {
      var t = step({ chems: [chem('', '', 'g')] });
      if (i !== (k > 0 && k < pr.steps.length ? k : 0)) t.skip = true;
      return t;
    }),
  };
}

installPasteGrid(newSample);
export { choose, newSample };
