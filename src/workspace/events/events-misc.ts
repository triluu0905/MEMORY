import { S, save } from '../core/state';
import { cst, runCalc } from '../calc/calc';
import { findP } from '../core/tree';
import { route } from '../core/route';
import { renderTree } from '../shell/sidebar';
import { $ } from '../core/util';
document.addEventListener('pointerdown', function (e) {
  var t = e.target as HTMLElement;
  if (!t.dataset || t.dataset.wsrz === undefined) return;
  var g = t.closest('.wsg') as HTMLElement,
    a = t.closest('.wsp') as HTMLElement;
  if (!g || !a) return;
  e.preventDefault();
  var x0 = e.clientX,
    w0 = a.getBoundingClientRect().width,
    w = w0;
  var mv = function (ev: PointerEvent) {
    w = Math.max(
      176,
      Math.min(416, w0 + (g.classList.contains('dock-right') ? -1 : 1) * (ev.clientX - x0)),
    );
    g.style.setProperty('--wspw', w + 'px');
  };
  var up = function () {
    document.removeEventListener('pointermove', mv);
    document.removeEventListener('pointerup', up);
    S.open.wspW = Math.round(w);
    save();
  };
  document.addEventListener('pointermove', mv);
  document.addEventListener('pointerup', up);
});
document.addEventListener('click', function (e) {
  var el = (e.target as HTMLInputElement).closest('.ptbl [data-el]');
  if (el) {
    var F = document.querySelector<any>('[data-mm]');
    if (F) {
      F.value += el.dataset.el;
      cst()!.mm = F.value;
      save();
      F.focus();
      runCalc();
    }
  }
});
document.addEventListener('focusout', function (e) {
  if (
    (e.target as HTMLInputElement).id === 'ptitle' &&
    !(e.target as HTMLInputElement).value.trim()
  ) {
    var p = findP(route.id);
    if (!p) return;
    p.name = 'Dự án chưa đặt tên';
    (e.target as HTMLInputElement).value = p.name;
    save();
    renderTree();
  }
});
$('scrim').addEventListener('transitionend', function () {
  if (!$('scrim').classList.contains('on')) $('scrim').classList.remove('lightbox');
});

export {};
