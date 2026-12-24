import { COND } from '../core/constants';
import { findP, walk } from '../core/tree';
import { num } from '../core/util';
import { isPresent } from '../../lib/trial-progress';
/* ---------- EXPORT ---------- */
var XO: any = {
  pid: null,
  sub: true,
  proc: true,
  ana: true,
  chem: true,
  table: true,
  img: true,
  charts: true,
  yield: true,
  sign: true,
  fmt: 'pdf',
  goal: '',
  concl: '',
  loaded: null,
};
function condTxt(st) {
  var c = st.cond || {},
    a = [];
  COND.forEach(function (k) {
    var v = k[0] === 'pH' ? c.pH : c[k[0]] && c[k[0]].v;
    if (v !== undefined && v !== '' && v != null)
      a.push(
        k[1] +
          ': ' +
          v +
          (k[0] === 'pH' ? '' : ' ' + (k[2] === '%' || k[2] === 'rpm' ? k[2] : c[k[0]].u)),
      );
  });
  return a;
}
function concTxt(st) {
  var c = st.cond || {},
    a = [];
  st.chems.forEach(function (ch) {
    var x = c.conc && c.conc[ch.id];
    if (x && x.v) a.push((ch.name || '?') + ': ' + x.v + ' ' + x.u);
  });
  return a;
}
function resTxt(st) {
  var r = st.res || {},
    a = [];
  if (r.m0 && r.m0.v) a.push('m₀: ' + r.m0.v + ' ' + r.m0.u);
  if (r.m1 && r.m1.v) a.push('m₁: ' + r.m1.v + ' ' + r.m1.u);
  if (r.yield) a.push('η: ' + r.yield + ' %');
  return a;
}
function xList() {
  var p = findP(XO.pid);
  if (!p) return [];
  var a = [p];
  if (XO.sub)
    walk(p.children, function (c) {
      a.push(c);
    });
  return a;
}
function xKey() {
  return 'memory.xo.' + XO.pid;
}
function xLoad() {
  var o: any = {};
  try {
    o = JSON.parse(localStorage.getItem(xKey()) || '{}') || {};
  } catch (e) {
    o = {};
  }
  // The project's own purpose is the default objective, so a report is never blank there by accident.
  XO.goal = o.goal || (findP(XO.pid) || {}).purpose || '';
  XO.concl = o.concl || '';
  XO.loaded = XO.pid;
}
function xSave() {
  try {
    localStorage.setItem(xKey(), JSON.stringify({ goal: XO.goal, concl: XO.concl }));
  } catch (e) {}
}
function chemRows(list) {
  var m: any = {},
    order = [];
  list.forEach(function (p) {
    p.samples.forEach(function (s) {
      s.steps.forEach(function (st) {
        if (!isPresent(st)) return;
        st.chems.forEach(function (c) {
          if (!c.name) return;
          var k = c.name.trim().toLowerCase(),
            e = m[k];
          if (!e) {
            e = m[k] = { name: c.name.trim(), tot: {}, n: 0 };
            order.push(k);
          }
          e.n++;
          var a = num(c.amount);
          if (a != null) {
            var u = c.unit || '';
            e.tot[u] = (e.tot[u] || 0) + a;
          }
        });
      });
    });
  });
  return order.map(function (k) {
    return m[k];
  });
}
export { XO, xLoad, xSave, condTxt, concTxt, resTxt, xList, chemRows };
