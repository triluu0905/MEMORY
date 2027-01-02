/* Drag a project row in the sidebar to reorder it among projects of the same level; its sub-projects move with it.
 * Same drag behavior as the step rows (project/step-drag.ts). Mouse and pen only: on touch screens a drag scrolls
 * and a long press opens the menu, which has Move up and Move down. */
import { paCanEdit } from '../../access/project-access-ui';
import { findP } from '../core/tree';
import { STORE, save } from '../core/state';
import { pushUndo } from '../core/feedback';
import { render } from '../core/render';
import { route } from '../core/route';
import { $ } from '../core/util';
import { renderTree, siblingsOf } from './sidebar';

/** Movement in px before a press becomes a drag, so a click and a double-click still work. */
const THRESHOLD = 5;

function projectMove(pid: string, from: number, to: number) {
  const p = findP(pid);
  if (!p) return;
  const list = siblingsOf(pid);
  if (list[from] !== p || from === to || to < 0 || to >= list.length) return;
  list.splice(from, 1);
  list.splice(to, 0, p);
  pushUndo('Đã đổi thứ tự dự án');
  save();
  renderTree();
  if (route.v === 'project') render();
}

$('tree').addEventListener('pointerdown', function (e: PointerEvent) {
  const target = e.target as HTMLElement;
  const row = target.closest<HTMLElement>('.tn');
  if (!row || e.button !== 0 || e.pointerType === 'touch' || target.closest('input,button')) return;
  const pid = row.dataset.pid;
  if (!pid || STORE.role === 'viewer' || !paCanEdit(pid)) return;
  const press: PointerEvent = e;
  // Rows of the same level, each with the block of sub-projects under it.
  const ids = siblingsOf(pid).map((p) => p.id);
  const rows = Array.from(row.parentElement!.children).filter(
    (el): el is HTMLElement => el.matches('.tn') && ids.includes((el as HTMLElement).dataset.pid!),
  );
  const ends = rows.map((r) => {
    const next = r.nextElementSibling;
    return next && next.matches('.tree') ? (next as HTMLElement) : r;
  });
  const from = rows.indexOf(row);
  let to = from,
    dragging = false;

  function clear() {
    row!.classList.remove('tdrag');
    rows.forEach((r) => r.classList.remove('tdrop-up'));
    ends.forEach((r) => r.classList.remove('tdrop-down'));
  }
  function move(ev: PointerEvent) {
    if (!dragging) {
      if (Math.hypot(ev.clientX - press.clientX, ev.clientY - press.clientY) < THRESHOLD) return;
      dragging = true;
      row!.setPointerCapture(press.pointerId);
      row!.classList.add('tdrag');
    }
    // The dragged project lands before the first other block whose middle is below the pointer.
    let before = 0;
    rows.forEach(function (r, k) {
      if (k === from) return;
      const middle = (r.getBoundingClientRect().top + ends[k].getBoundingClientRect().bottom) / 2;
      if (ev.clientY > middle) before++;
    });
    to = before;
    rows.forEach((r, k) => r.classList.toggle('tdrop-up', k === to && to < from));
    ends.forEach((r, k) => r.classList.toggle('tdrop-down', k === to && to > from));
  }
  function end(ok: boolean) {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancel);
    document.removeEventListener('keydown', key, true);
    if (!dragging) return;
    clear();
    // The click that ends a drag must not open the project.
    const swallow = (ev: Event) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    document.addEventListener('click', swallow, true);
    setTimeout(() => document.removeEventListener('click', swallow, true));
    if (ok && row!.isConnected) projectMove(pid!, from, to);
  }
  function up() {
    end(true);
  }
  function cancel() {
    end(false);
  }
  function key(ev: KeyboardEvent) {
    if (ev.key !== 'Escape' || !dragging) return;
    ev.stopPropagation();
    // The button is still down: swallow the click its release makes.
    document.addEventListener(
      'pointerup',
      () => {
        const swallow = (c: Event) => c.stopPropagation();
        document.addEventListener('click', swallow, true);
        setTimeout(() => document.removeEventListener('click', swallow, true));
      },
      { once: true },
    );
    dragging = false;
    clear();
    end(false);
  }
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', cancel);
  document.addEventListener('keydown', key, true);
});

export {};
