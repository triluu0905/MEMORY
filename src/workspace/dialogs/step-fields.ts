import { iconSvg } from '../../ui/icon';
import { btnClass } from '../../ui/button';
import { request } from '../../lib/api';
import { suggestFields, type CatalogField } from '../../lib/lab-catalog';
import {
  FIELDS_MAX,
  activeFields,
  addToSteps,
  copyToSteps,
  countShared,
  editInSteps,
  fieldsOf,
  hideInSteps,
  moveInSteps,
  removeFromSteps,
  sharedFields,
  spreadFields,
  type FieldError,
} from '../../lib/step-fields';
import type { Process, ProcessStep, Project } from '../../lib/workspace-types';
import { openContextMenu, type MenuItem } from '../../ui/context-menu';
import { pushUndo, toast } from '../core/feedback';
import { render } from '../core/render';
import { STORE, logA, save } from '../core/state';
import { findP, touch } from '../core/tree';
import { $, esc, uid } from '../core/util';
import { procById } from '../project/process';
import { closeDlg, dhead, openDlg } from './dialogs';

import { canEditFields } from './step-fields-button';
import { ERRORS, button, hiddenHtml, rowHtml } from './step-fields-rows';

/** Dialog "Trường của mọi bước" (specs/step-fields, screen 2): each change goes to every step of the procedure. */

/** The row that adds a field. It is not in the project until its name is accepted. */
const DRAFT = '+';
type Typed = { name: string; unit: string; error: FieldError | null };
type Found = { p: Project; pr: Process; steps: ProcessStep[] };

let copyInto: ((fromProc: string) => void) | null = null;
/** Runs from the "Chép từ quy trình khác" menu of the open dialog. */
export function stepFieldsCopy(fromProc: string): void {
  copyInto?.(fromProc);
}

export function stepFieldsDlg(pid: string, proc: string): void {
  /* Undo, or data loaded again, replaces the objects: find the procedure by id every time. */
  function find(): Found | null {
    const p = findP(pid) as Project | null;
    const pr = p && procById(p, proc);
    return p && pr && pr.steps.length && canEditFields(p) ? { p, pr, steps: pr.steps } : null;
  }
  const first = find();
  if (!first) return;

  /** Rows whose text is refused. They keep what was typed until it is corrected or the dialog closes. */
  const typed = new Map<string, Typed>();
  let notice = '';
  let painted = '';
  let changed = false;
  let open = true;
  /** The lab's catalog, read each time the dialog opens. Empty while loading, on failure and outside a lab. */
  let catalog: CatalogField[] = [];

  openDlg(
    '<div class="sfdlg">' +
      dhead(esc(first.pr.name), 'Trường của mọi bước') +
      '<div class="db"></div><div class="df"><button type="button" ' +
      btnClass(['pri']) +
      ' data-sf="done">Xong</button></div></div>',
    closed,
  );
  const root = $('dlg').querySelector('.sfdlg') as HTMLElement;
  const body = root.querySelector<HTMLElement>('.db')!;
  const rows = () => Array.from(body.querySelectorAll<HTMLElement>('.sfrow'));
  const rowOf = (id: string) => rows().find((r) => r.dataset.id === id);
  const nameOf = (row: HTMLElement) => row.querySelector<HTMLInputElement>('.sfname')!;
  const unitOf = (row: HTMLElement) => row.querySelector<HTMLInputElement>('.sfunit')!;

  /* ---------- drawing ---------- */

  const signature = (f: Found) =>
    JSON.stringify([
      f.steps.length,
      sharedFields(f.steps).map((x) => [x.id, x.name, x.unit, x.shown, countShared(f.p, x)]),
    ]);

  function paint(): void {
    const f = find();
    if (!f) return lost();
    const all = sharedFields(f.steps);
    const active = all.filter((x) => x.shown);
    const hidden = all.filter((x) => !x.shown);
    const total = f.steps.length;
    const partial = active.some((x) => x.shown < total);
    for (const id of typed.keys())
      if (id !== DRAFT && !active.some((x) => x.id === id)) typed.delete(id);
    const shown = active.map((x) => ({ ...x, ...typed.get(x.id) }));
    const draft = typed.get(DRAFT);
    const list =
      shown
        .map((x) =>
          rowHtml(
            x,
            countShared(f.p, x),
            x.shown < total ? 'Mới có ở ' + x.shown + '/' + total + ' bước' : '',
          ),
        )
        .join('') + (draft ? rowHtml({ ...draft, id: DRAFT }, 0) : '');
    body.innerHTML =
      (list
        ? '<div class="sflist">' + list + '</div>'
        : '<p class="sfempty">Chưa có trường nào. Trường thêm ở đây có ở mọi bước.</p>') +
      '<div class="sftools">' +
      button('add', 'Thêm trường', 'plus') +
      (partial ? button('spread', 'Đưa đủ vào mọi bước', 'check') : '') +
      (sources(f).length
        ? '<button type="button" ' +
          btnClass(['sm']) +
          ' data-sf="copy" aria-haspopup="menu">' +
          iconSvg('copy') +
          'Chép từ quy trình khác</button>'
        : '') +
      '</div>' +
      '<div class="sfsug" hidden></div>' +
      '<div class="hint" role="status"' +
      (notice ? '' : ' hidden') +
      '>' +
      notice +
      '</div>' +
      (hidden.length
        ? '<div class="sfhidden"><small>Đã ẩn (' +
          hidden.length +
          ')</small><ul>' +
          hidden.map((x) => hiddenHtml(x, countShared(f.p, x))).join('') +
          '</ul></div>'
        : '');
    painted = signature(f);
    number();
    suggest();
  }

  /** Filled apart from `paint`: the catalog arrives late and a row save must not redraw the inputs. */
  function suggest(): void {
    const f = find();
    const box = body.querySelector<HTMLElement>('.sfsug');
    if (!f || !box) return;
    const items = suggestFields({ fields: f.steps.flatMap(fieldsOf) }, catalog);
    box.hidden = !items.length;
    box.innerHTML = items.length
      ? '<small>Từ danh mục của lab</small>' +
        items
          .map(
            (x) =>
              '<button type="button" ' +
              btnClass(['sm']) +
              ' data-sf="pick" data-cat="' +
              esc(x.id) +
              '">' +
              iconSvg('plus') +
              '<span translate="no">' +
              esc(x.unit ? x.name + ' · ' + x.unit : x.name) +
              '</span></button>',
          )
          .join('')
      : '';
  }

  const addedLog = (f: Found, name: string) =>
    'Thêm trường <b>' + esc(name.trim()) + '</b> vào mọi bước của <b>' + esc(f.pr.name) + '</b>';

  function pick(id: string): void {
    const f = find();
    if (!f) return lost();
    const item = catalog.find((x) => x.id === id);
    if (!item) return;
    notice = '';
    const error = addToSteps(f.steps, item, uid);
    if (error) notice = ERRORS[error];
    else done(f, 'Đã thêm trường', addedLog(f, item.name));
    paint();
    const next = body.querySelector<HTMLElement>('.sfsug [data-sf="pick"]');
    if (next) next.focus();
    else focusTool('add');
  }

  /** Labels, handles and error lines, without redrawing the rows: the focused input must stay. */
  function number(): void {
    const all = rows();
    const saved = all.filter((r) => r.dataset.id !== DRAFT).length;
    all.forEach((row, i) => {
      const grip = row.querySelector<HTMLButtonElement>('.sfgrip')!;
      grip.disabled = row.dataset.id === DRAFT || saved < 2;
      grip.title = 'Kéo, hoặc dùng phím mũi tên lên và xuống';
      grip.setAttribute(
        'aria-label',
        'Đổi thứ tự trường ' + (i + 1) + '. Kéo, hoặc dùng phím mũi tên lên và xuống',
      );
      const error = typed.get(row.dataset.id!)?.error || null;
      const line = row.querySelector<HTMLElement>('.sferr')!;
      line.id = 'sferr' + i;
      line.hidden = !error;
      line.textContent = error ? ERRORS[error] : '';
      const inUnit = !!error && error.startsWith('unit');
      [nameOf(row), unitOf(row)].forEach((input, k) => {
        input.setAttribute('aria-label', (k ? 'Đơn vị của trường ' : 'Tên trường ') + (i + 1));
        const bad = !!error && inUnit === !!k;
        input.toggleAttribute('aria-invalid', bad);
        if (bad) input.setAttribute('aria-describedby', line.id);
        else input.removeAttribute('aria-describedby');
      });
    });
  }

  function lost(): void {
    typed.clear();
    closeDlg();
    toast('Quy trình này không còn, hoặc bạn không còn quyền sửa');
  }

  /* ---------- changes ---------- */

  function done(f: Found, label: string, log = ''): void {
    changed = true;
    touch(f.p);
    if (log) logA(log, f.p.id);
    pushUndo(label);
    save();
    painted = signature(f);
    suggest();
  }

  /** Save one row when its text changed. The row is not redrawn, so a click under way still lands. */
  function commit(row: HTMLElement): void {
    const f = find();
    if (!f) return;
    const id = row.dataset.id!;
    const draft = { name: nameOf(row).value, unit: unitOf(row).value };
    if (id === DRAFT) {
      let newId = '';
      /* The row is known by its field in the first step. */
      const error = addToSteps(f.steps, draft, () => {
        const id = uid();
        newId ||= id;
        return id;
      });
      if (error) typed.set(DRAFT, { ...draft, error });
      else {
        typed.delete(DRAFT);
        row.dataset.id = newId;
        done(f, 'Đã thêm trường', addedLog(f, draft.name));
      }
    } else {
      const all = sharedFields(f.steps);
      const field = all.find((x) => x.id === id);
      if (!field) return;
      const before = field.name + '\n' + field.unit;
      if (draft.name + '\n' + draft.unit === before) typed.delete(id);
      else {
        const error = editInSteps(f.p, f.steps, id, draft);
        if (error) typed.set(id, { ...draft, error });
        else {
          typed.delete(id);
          const now = sharedFields(f.steps);
          if (signature(f) !== painted) done(f, 'Đã sửa trường');
          /* The new name and unit match a field of other steps: the two rows are one field now. */
          if (now.length < all.length) return repaint();
        }
      }
    }
    number();
  }
  /** Draw the rows again and put the focus back where it was. */
  function repaint(): void {
    const at = document.activeElement as HTMLElement | null;
    const id = at?.closest<HTMLElement>('.sfrow')?.dataset.id;
    const unit = !!at?.matches('.sfunit');
    const inside = !!at && body.contains(at);
    paint();
    const row = id && rowOf(id);
    if (row) (unit ? unitOf(row) : nameOf(row)).focus();
    else if (inside) focusTool('add');
  }
  const commitAll = () => rows().forEach(commit);

  function add(): void {
    const f = find();
    if (!f) return lost();
    notice = '';
    if (!typed.has(DRAFT)) {
      if (f.steps.some((s) => fieldsOf(s).length >= FIELDS_MAX)) notice = ERRORS.full;
      else typed.set(DRAFT, { name: '', unit: '', error: null });
      paint();
    }
    const row = rowOf(DRAFT);
    if (row) nameOf(row).focus();
    else focusTool('add');
  }
  const focusTool = (act: string) =>
    body.querySelector<HTMLButtonElement>('.sftools [data-sf="' + act + '"]')?.focus();

  function remove(id: string): void {
    const f = find();
    if (!f) return lost();
    typed.delete(id);
    if (id !== DRAFT && !removeFromSteps(f.p, f.steps, id)) done(f, 'Đã xóa trường');
    paint();
    focusTool('add');
  }

  function setHidden(id: string, hidden: boolean): void {
    const f = find();
    if (!f) return lost();
    const field = sharedFields(f.steps).find((x) => x.id === id);
    if (field && !hideInSteps(f.steps, id, hidden))
      if (hidden)
        done(
          f,
          'Đã ẩn trường',
          'Ẩn trường <b>' +
            esc(field.name) +
            '</b> khỏi mọi bước của <b>' +
            esc(f.pr.name) +
            '</b>',
        );
      else done(f, 'Đã hiện lại trường');
    paint();
    if (hidden) focusTool('add');
    else rowOf(id)?.querySelector<HTMLElement>('.sfname')!.focus();
  }

  function move(id: string, to: number): void {
    const f = find();
    if (!f) return lost();
    const last = sharedFields(f.steps).filter((x) => x.shown).length - 1;
    if (moveInSteps(f.steps, id, to)) {
      notice = '';
      done(f, 'Đã đổi thứ tự trường');
      paint();
    } else if (to >= 0 && to <= last) {
      notice = 'Chưa đổi được thứ tự vì có trường chưa có ở mọi bước';
      paint();
    }
    const grip = rowOf(id)?.querySelector<HTMLElement>('.sfgrip');
    grip?.focus();
    grip?.scrollIntoView({ block: 'nearest' });
  }

  /** Old fields can be in some steps only. Put them in every step. */
  function spread(): void {
    const f = find();
    if (!f) return lost();
    const result = spreadFields(f.steps, uid);
    notice = result.skipped
      ? 'Còn ' + result.skipped + ' trường chưa đưa được vì có bước đã đủ trường hoặc trùng tên'
      : '';
    if (result.added)
      done(
        f,
        'Đã đưa ' + result.added + ' trường vào mọi bước',
        'Đưa ' + result.added + ' trường vào mọi bước của <b>' + esc(f.pr.name) + '</b>',
      );
    paint();
    focusTool('add');
  }

  /* ---------- copy from another procedure ---------- */

  const sources = (f: Found) =>
    f.p.processes.filter((x) => x.id !== proc && x.steps.some((s) => activeFields(s).length));

  function copyMenu(opener: HTMLElement): void {
    const f = find();
    if (!f) return lost();
    const items: MenuItem[] = sources(f).map((x) => ({
      label: x.name,
      icon: 'i-copy',
      act: 'pstepFieldsCopy',
      data: { proc: x.id },
    }));
    const at = opener.getBoundingClientRect();
    openContextMenu(items, at.left, at.bottom + 4, { label: 'Chép từ quy trình khác', opener });
  }

  copyInto = (fromProc) => {
    const f = find();
    if (!f) return lost();
    const from = sources(f).find((x) => x.id === fromProc);
    if (!from) return paint();
    const result = copyToSteps(from.steps, f.steps, uid);
    if (!result.ok) notice = 'Không chép trường nào vì bước sẽ có hơn ' + FIELDS_MAX + ' trường';
    else {
      notice = result.skipped ? 'Bỏ qua ' + result.skipped + ' trường trùng tên' : '';
      if (result.added)
        done(
          f,
          'Đã chép ' + result.added + ' trường',
          'Chép ' + result.added + ' trường vào mọi bước của <b>' + esc(f.pr.name) + '</b>',
        );
    }
    paint();
    focusTool('copy');
  };

  /* ---------- events ---------- */

  let pressing = false;
  let waiting: HTMLElement | null = null;
  const settle = () => {
    const row = waiting;
    waiting = null;
    if (open && row?.isConnected && !row.contains(document.activeElement)) commit(row);
  };
  const released = () => {
    pressing = false;
    setTimeout(settle);
  };
  root.addEventListener('pointerdown', () => (pressing = true), true);
  addEventListener('pointerup', released, true);
  addEventListener('pointercancel', released, true);

  /* A row is saved when focus leaves it. During a click, wait for the release: an error line that appears
     in between would move the button away from the pointer. */
  body.addEventListener('focusout', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.sfrow');
    if (!open || !row || row.contains(e.relatedTarget as Node | null)) return;
    if (waiting && waiting !== row && waiting.isConnected) commit(waiting);
    waiting = row;
    if (!pressing) setTimeout(settle);
  });

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-sf]');
    if (!b) return;
    const act = b.dataset.sf;
    const id = b.closest<HTMLElement>('[data-id]')?.dataset.id;
    if (act === 'grip') return;
    /* An untouched new row would be refused for its empty name. */
    const empty = act === 'pick' && rowOf(DRAFT);
    if (empty && !nameOf(empty).value.trim() && !unitOf(empty).value.trim()) {
      typed.delete(DRAFT);
      empty.remove();
    }
    /* The row being deleted needs no saving first; the others do. */
    rows().forEach((row) => {
      if (act !== 'del' || row.dataset.id !== id) commit(row);
    });
    if (act === 'add') add();
    else if (act === 'spread') spread();
    else if (act === 'copy') copyMenu(b);
    else if (act === 'done') finish();
    else if (act === 'pick') pick(b.dataset.cat!);
    else if (id && act === 'del') remove(id);
    else if (id) setHidden(id, act === 'hide');
  });

  function finish(): void {
    const draft = typed.get(DRAFT);
    if (draft && !draft.name.trim() && !draft.unit.trim()) typed.delete(DRAFT);
    const bad = rows().find((row) => typed.has(row.dataset.id!));
    if (!bad) return closeDlg();
    const unit = typed.get(bad.dataset.id!)!.error?.startsWith('unit');
    (unit ? unitOf(bad) : nameOf(bad)).focus();
  }

  body.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    const row = target.closest<HTMLElement>('.sfrow');
    if (!row) return;
    if (e.key === 'Enter' && target instanceof HTMLInputElement && !e.isComposing) {
      e.preventDefault();
      commit(row);
    } else if (target.matches('.sfgrip') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const id = row.dataset.id!;
      commitAll();
      move(id, rows().indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1));
    }
  });

  /* Same drag behavior as the step rows (project/step-drag.ts): the row under the pointer is the drop target. */
  body.addEventListener('pointerdown', (e) => {
    const grip = (e.target as HTMLElement).closest<HTMLButtonElement>('.sfgrip');
    if (!grip || grip.disabled || e.button) return;
    e.preventDefault();
    commitAll();
    grip.focus();
    const list = rows().filter((r) => r.dataset.id !== DRAFT);
    const row = grip.closest<HTMLElement>('.sfrow')!;
    const from = list.indexOf(row);
    let to = from;
    row.classList.add('pdrag');
    grip.setPointerCapture(e.pointerId);
    const over = (ev: PointerEvent) => {
      const box = body.getBoundingClientRect();
      if (ev.clientY < box.top + 24) body.scrollTop -= 12;
      else if (ev.clientY > box.bottom - 24) body.scrollTop += 12;
      const hit = list.findIndex((r) => {
        const b = r.getBoundingClientRect();
        return ev.clientY < b.top + b.height / 2;
      });
      /* `hit` is the gap above that row; below the dragged row the gap belongs to the row before it. */
      const gap = hit < 0 ? list.length : hit;
      to = gap > from ? gap - 1 : gap;
      list.forEach((r, k) => {
        r.classList.toggle('pdrop-up', k === to && to < from);
        r.classList.toggle('pdrop-down', k === to && to > from);
      });
    };
    const end = (ev: PointerEvent) => {
      grip.removeEventListener('pointermove', over);
      grip.removeEventListener('pointerup', end);
      grip.removeEventListener('pointercancel', end);
      list.forEach((r) => r.classList.remove('pdrag', 'pdrop-up', 'pdrop-down'));
      if (open && ev.type === 'pointerup' && to !== from) move(row.dataset.id!, to);
    };
    grip.addEventListener('pointermove', over);
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  });

  /* The page behind is drawn again after undo, redo or a reload of the data: follow it. */
  const watch = new MutationObserver(() => {
    const f = find();
    if (!f) lost();
    else if (signature(f) !== painted) {
      notice = '';
      paint();
    }
  });
  watch.observe($('view'), { childList: true });

  function closed(): void {
    commitAll();
    open = false;
    copyInto = null;
    watch.disconnect();
    removeEventListener('pointerup', released, true);
    removeEventListener('pointercancel', released, true);
    const draft = typed.get(DRAFT);
    if (draft && !draft.name.trim() && !draft.unit.trim()) typed.delete(DRAFT);
    if (typed.size) toast('Có trường chưa được lưu vì tên hoặc đơn vị chưa hợp lệ');
    if (changed) render();
    document
      .querySelector<HTMLElement>('#view [data-act="pstepFields"], #view [data-act="wsTools"]')
      ?.focus({ preventScroll: true });
  }

  paint();
  if (STORE.workspaceId)
    request<{ fields: CatalogField[] }>(
      '/lab-catalog?workspace=' + encodeURIComponent(STORE.workspaceId),
    ).then(
      (r) => {
        catalog = r.fields;
        if (open) suggest();
      },
      () => {} /* no suggestions; fields are still typed by hand */,
    );
  setTimeout(() => open && !body.contains(document.activeElement) && focusTool('add'), 80);
}
