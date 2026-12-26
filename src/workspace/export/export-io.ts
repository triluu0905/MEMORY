import { resultText } from '../../lib/result-fields';
import { COND } from '../core/constants';
import { XO, concTxt, reportHTML, xList, xLoad, xSave } from './report';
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
  var q = function (x: unknown) {
    var v = String(x == null ? '' : x);
    return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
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
      ]);
    });
  });
  return rows
    .map(function (r) {
      return r.map(q).join(',');
    })
    .join('\n');
}

var xTimer: any = 0;
function xEvents(e: Event) {
  var t = e.target as HTMLInputElement;
  if (t.dataset.xt) {
    XO[t.dataset.xt] = t.value;
    xSave();
    clearTimeout(xTimer);
    xTimer = setTimeout(function () {
      $('paper').innerHTML = reportHTML();
    }, 250);
    return true;
  }
  if (t.dataset.xo) {
    XO[t.dataset.xo] = t.checked;
    $('paper').innerHTML = reportHTML();
    $('xinfo').textContent = xList().length + ' dự án · A4';
    return true;
  }
  if (t.id === 'xp') {
    XO.pid = t.value;
    xLoad();
    document.querySelectorAll<HTMLTextAreaElement>('[data-xt]').forEach(function (a) {
      a.value = XO[a.dataset.xt as string];
    });
    $('paper').innerHTML = reportHTML();
    $('xinfo').textContent = xList().length + ' dự án · A4';
    return true;
  }
  return false;
}

export { dl, csv, xEvents };
