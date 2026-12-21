import { register } from '.';
import { C_, balState, cst, ctarget, cval, phState, ucState } from '../../calc/calc';
import { CALCS } from '../../calc/calc-catalog';
import { DIM } from '../../calc/calc-math';
import { route } from '../../core/route';
import { save } from '../../core/state';
import { $ } from '../../core/util';
import { render } from '../../core/render';

register('target', ({ b }) => {
  cst().t[route.id || CALCS[0].id] = b.dataset.k;
  save();
  render();
});
register('preset', ({ b }) => {
  const cc = C_(route.id),
    pr = cc.presets[+(b.dataset.i as string)][1];
  Object.keys(pr).forEach(function (k) {
    const r = cval(cc, k);
    r.v = String(pr[k]);
    if (
      cc.v.find(function (v: any) {
        return v[0] === k;
      })[3] === 'mm'
    )
      r.u = 'g/mol';
    if (k === 'd') r.u = 'g/mL';
  });
  if (typeof pr === 'object' && pr && String(ctarget(cc)) in pr) cst().t[cc.id] = cc.t;
  save();
  render();
});
register('phMode', ({ b }) => {
  phState().mode = b.dataset.k;
  save();
  render();
});
register('balEx', ({ b }) => {
  balState().eq = b.dataset.e;
  save();
  render();
});
register('ucDim', ({ b }) => {
  ucState().d = b.dataset.k;
  ucState().f = DIM[b.dataset.k as string].b;
  save();
  render();
});
register('saveHist', () => {
  const cr = $('cres').dataset.r;
  if (cr) {
    cst().h.unshift({ id: C_(route.id).id, n: C_(route.id).name, r: cr });
    cst().h = cst().h.slice(0, 8);
    save();
    render();
  }
});
register('clrHist', () => {
  cst().h = [];
  save();
  render();
});
