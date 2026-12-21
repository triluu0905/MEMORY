import { findP, touch } from '../core/tree';
import { procById, procRestore, procSamples, procSnap } from './process';
import { STORE, logA, save } from '../core/state';
import { esc } from '../core/util';
import { pushUndo } from '../core/feedback';
import { render } from '../core/render';
import { route } from '../core/route';
function stepMove(pid: string | null, proc: string, from: number, to: number) {
  var p = findP(pid),
    pm = p && procById(p, proc);
  if (
    !p ||
    !pm ||
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= pm.steps.length ||
    to >= pm.steps.length
  )
    return;
  var snap = procSnap(p, pm),
    px = p.id,
    mid = pm.id;
  var mv = function (arr: unknown[]) {
    if (arr.length > Math.max(from, to)) arr.splice(to, 0, arr.splice(from, 1)[0]);
  };
  mv(pm.steps);
  procSamples(p, pm).forEach(function (sm) {
    mv(sm.steps);
  });
  touch(p);
  logA('Đổi thứ tự bước trong quy trình <b>' + esc(pm.name) + '</b>', p.id);
  pushUndo('Đã đổi thứ tự bước', function () {
    return procRestore(px, mid, snap);
  });
  save();
  render();
}
/* Drag a step row by its grip (pointer events: mouse, pen and touch). The row under the pointer is the drop target. */
document.addEventListener('pointerdown', function (e) {
  const g = (e.target as HTMLElement).closest<HTMLElement>('.pgrip');
  if (!g || (g as HTMLButtonElement).disabled || STORE.role === 'viewer') return;
  const grip: HTMLElement = g; // the nested handlers below need the non-null grip
  e.preventDefault();
  var rows = Array.prototype.slice.call(
      g.closest('tbody')!.querySelectorAll('tr[data-pi]'),
    ) as HTMLElement[],
    from = Number(g.dataset.k),
    to = from,
    row = g.closest('tr')!;
  row.classList.add('pdrag');
  g.setPointerCapture(e.pointerId);
  function mark() {
    rows.forEach(function (r, k) {
      r.classList.toggle('pdrop-up', k === to && to < from);
      r.classList.toggle('pdrop-down', k === to && to > from);
    });
  }
  function mv(ev: PointerEvent) {
    to = rows.length - 1;
    for (var k = 0; k < rows.length; k++) {
      var b = rows[k].getBoundingClientRect();
      if (ev.clientY < b.top + b.height / 2) {
        to = k;
        break;
      }
    }
    mark();
  }
  function end(ev: PointerEvent, ok: boolean) {
    grip.removeEventListener('pointermove', mv);
    grip.removeEventListener('pointerup', up);
    grip.removeEventListener('pointercancel', cancel);
    rows.forEach(function (r) {
      r.classList.remove('pdrag', 'pdrop-up', 'pdrop-down');
    });
    if (ok && to !== from) stepMove(route.id, grip.dataset.proc as string, from, to);
  }
  function up(ev: PointerEvent) {
    end(ev, true);
  }
  function cancel(ev: PointerEvent) {
    end(ev, false);
  }
  g.addEventListener('pointermove', mv);
  g.addEventListener('pointerup', up);
  g.addEventListener('pointercancel', cancel);
});

export {};
