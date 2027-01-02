import { go, ptab, route } from '../core/route';
import { closeSide } from '../shell/topbar';
import { openSample } from '../project/open-sample';
import { findP, findStep } from '../core/tree';
import { step } from '../core/state';
import { dispatch } from './actions';
import './actions/all';
document.addEventListener('click', function (e) {
  var g = (e.target as HTMLInputElement).closest('[data-go]');
  if (g) {
    go(g.dataset.go as string);
    closeSide();
    return;
  }
  var pt = (e.target as HTMLInputElement).closest<HTMLElement>('[data-ptab]');
  if (pt && !(e.target as HTMLInputElement).closest('[data-act]') && route.id) {
    e.preventDefault();
    go('project', route.id, pt.dataset.ptab);
    return;
  }
  var gs = (e.target as HTMLInputElement).closest<HTMLElement>('[data-gosample]');
  if (gs) {
    openSample(gs.dataset.pp as string, gs.dataset.gosample);
    return;
  }
  var gt = (e.target as HTMLInputElement).closest<HTMLElement>('[data-gotab]');
  if (gt) {
    go('project', gt.dataset.pp, gt.dataset.gotab);
    return;
  }
  var gp = (e.target as HTMLInputElement).closest('[data-goP]');
  if (gp && !(e.target as HTMLInputElement).closest('#npop')) {
    go('project', gp.getAttribute('data-goP'));
    return;
  }
  var b = (e.target as HTMLInputElement).closest('[data-act]');
  if (!b) return;
  var a = b.dataset.act,
    sid = b.dataset.step,
    f = sid ? findStep(sid) : null,
    p = (b.dataset.pid ? findP(b.dataset.pid) : null) || (route.id ? findP(route.id) : null);
  dispatch({ b: b as HTMLElement, a: a as string, sid: sid, f: f, p: p, e: e });
});

export {};
