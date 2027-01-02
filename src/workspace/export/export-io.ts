import { resultText } from '../../lib/result-fields';
import { csvText, fieldExport, trialStepOf } from '../../lib/field-export';
import { COND } from '../core/constants';
import { hintOf, matPickHTML } from './report-project';
import { XO, concTxt, pickHTML, xList, xLoad, xPaint, xPick, xSave, xSyncPick } from './report';
import { $, fdate } from '../core/util';
import { isPresent } from '../../lib/trial-progress';
import type { Project } from '../../lib/workspace-types';
function dl(name: string, data: BlobPart, type = 'application/octet-stream') {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
function csv(p: Project) {
  var fields = fieldExport([p]);
  var rows = [
    [
      'No.',
      'Step',
      'Ngày',
      'Procedure',
      'Procedure file',
      'Hóa chất',
      'Định lượng',
      'Nồng độ',
      'Điều kiện',
      'm0',
      'm1',
      'Hiệu suất (%)',
      'Kết quả',
      'Hình ảnh',
      'Ghi chú',
      ...fields.heads,
    ],
  ];
  p.samples.forEach(function (s) {
    s.steps.forEach(function (st, i) {
      if (!isPresent(st)) return;
      var c = st.cond || {};
      var env = COND.map(function (k) {
        var v = k[0] === 'pH' ? c.pH : c[k[0]] && c[k[0]].v;
        return v
          ? k[3] +
              '=' +
              v +
              (k[0] === 'pH' ? '' : ' ' + (c[k[0]].u || (k[2] === 'rpm' ? 'rpm' : '%')))
          : '';
      })
        .filter(Boolean)
        .join('; ');
      var conc = concTxt(st).join('; ');
      var r = st.res || {};
      rows.push([
        s.code,
        i + 1,
        fdate(s.date),
        st.procText,
        st.procFile ? st.procFile.name : '',
        st.chems
          .map(function (x) {
            return x.name;
          })
          .join('; '),
        st.chems
          .map(function (x) {
            return x.amount + ' ' + x.unit;
          })
          .join('; '),
        conc,
        env,
        r.m0 && r.m0.v ? r.m0.v + ' ' + r.m0.u : '',
        r.m1 && r.m1.v ? r.m1.v + ' ' + r.m1.u : '',
        r.yield ?? '',
        resultText(r).join('; '),
        st.images
          .map(function (x) {
            return x.name;
          })
          .join('; '),
        st.note,
        ...fields.texts(trialStepOf(p, s, i), st),
      ]);
    });
  });
  return csvText(rows);
}

var xTimer: any = 0;
/** Redraw the sample list after the project or its subproject setting changes. */
function repick() {
  $('xpick').innerHTML = pickHTML();
  xSyncPick();
  $('xmat').innerHTML = matPickHTML();
  // An empty box shows what the project has, so the hint follows the project.
  document.querySelectorAll<HTMLTextAreaElement>('.xrep [data-xt]').forEach((a) => {
    const hint = hintOf(a.dataset.xt as string);
    if (hint) a.placeholder = hint;
  });
}
function xEvents(e: Event) {
  var t = e.target as HTMLInputElement;
  if (t.dataset.xt) {
    XO[t.dataset.xt] = t.value;
    xSave();
    clearTimeout(xTimer);
    xTimer = setTimeout(function () {
      xPaint();
    }, 250);
    return true;
  }
  if (t.dataset.xy) {
    XO[t.dataset.xy] = t.value;
    xSave();
    xPaint();
    return true;
  }
  if (t.dataset.xh) {
    XO.hide = XO.hide.filter((k: string) => k !== t.dataset.xh);
    if (!t.checked) XO.hide.push(t.dataset.xh);
    xSave();
    xPaint();
    return true;
  }
  if (t.dataset.xm) {
    XO.matimg = XO.matimg.filter((k: string) => k !== t.dataset.xm);
    if (t.checked) XO.matimg.push(t.dataset.xm);
    xSave();
    xPaint();
    return true;
  }
  if (t.dataset.xs) {
    xPick(t.dataset.xs, t.checked);
    xPaint();
    return true;
  }
  if (t.dataset.xo) {
    XO[t.dataset.xo] = t.checked;
    if (t.dataset.xo === 'sub') repick();
    xPaint();
    $('xinfo').textContent = xList().length + ' dự án · A4';
    return true;
  }
  if (t.id === 'xp') {
    XO.pid = t.value;
    xLoad();
    document.querySelectorAll<HTMLTextAreaElement>('[data-xt]').forEach(function (a) {
      a.value = XO[a.dataset.xt as string];
    });
    document.querySelectorAll<HTMLSelectElement>('[data-xy]').forEach(function (a) {
      a.value = XO[a.dataset.xy as string];
    });
    document.querySelectorAll<HTMLInputElement>('[data-xh]').forEach(function (a) {
      a.checked = !XO.hide.includes(a.dataset.xh);
    });
    repick();
    xPaint();
    $('xinfo').textContent = xList().length + ' dự án · A4';
    return true;
  }
  return false;
}

export { dl, csv, xEvents };
