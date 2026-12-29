import { paCanEdit } from '../../access/project-access-ui';
import { request } from '../../lib/api';
import { suggestFields, type CatalogField } from '../../lib/lab-catalog';
import {
  FIELD_NAME_MAX,
  FIELD_UNIT_MAX,
  FIELDS_MAX,
  activeFields,
  addField,
  copyFields,
  countValues,
  editField,
  fieldsOf,
  moveField,
  removeField,
  setFieldHidden,
  type FieldError,
} from '../../lib/step-fields';
import type { Process, ProcessStep, Project, StepField } from '../../lib/workspace-types';
import { openContextMenu, type MenuItem } from '../../ui/context-menu';
import { pushUndo, toast } from '../core/feedback';
import { render } from '../core/render';
import { STORE, logA, save } from '../core/state';
import { findP, touch } from '../core/tree';
import { $, esc, uid } from '../core/util';
import { procById } from '../project/process';
import { closeDlg, dhead, openDlg } from './dialogs';

/** Dialog "Trường của bước" (specs/step-fields, screen 2). */

export const canEditFields = (p: Project) => STORE.role !== 'viewer' && paCanEdit(p.id);
const icon = (id: string) => '<svg class="i"><use href="#i-' + id + '"/></svg>';

/** Opens the dialog from the table and from the procedure tab. Not drawn for people who can only view. */
export function stepFieldsButton(p: Project, pr: Process, i: number): string {
  if (!canEditFields(p)) return '';
  return (
    '<button type="button" class="btn sm sfopen" data-act="pstepFields" data-proc="' +
    esc(pr.id) +
    '" data-ps="' +
    esc(pr.steps[i].id) +
    '" aria-haspopup="dialog" aria-label="Trường của bước ' +
    (i + 1) +
    '">' +
    icon('edit') +
    'Trường</button>'
  );
}

const ERRORS: Record<FieldError, string> = {
  full: 'Mỗi bước tối đa ' + FIELDS_MAX + ' trường, tính cả trường đã ẩn',
  missing: 'Trường này không còn',
  'name-empty': 'Nhập tên trường',
  'name-long': 'Tên trường tối đa ' + FIELD_NAME_MAX + ' ký tự',
  'name-taken': 'Bước này đã có trường cùng tên, kể cả trường đã ẩn',
  'unit-long': 'Đơn vị tối đa ' + FIELD_UNIT_MAX + ' ký tự',
  'unit-locked': 'Đơn vị bị khóa vì trường đã có giá trị',
  'in-use': 'Trường đã có giá trị nên chỉ ẩn được',
};

/** The row that adds a field. It is not in the project until its name is accepted. */
const DRAFT = '+';
type Typed = { name: string; unit: string; error: FieldError | null };
type Found = { p: Project; pr: Process; step: ProcessStep; index: number };

let copyInto: ((fromStep: string) => void) | null = null;
/** Runs from the "Chép từ bước khác" menu of the open dialog. */
export function stepFieldsCopy(fromStep: string): void {
  copyInto?.(fromStep);
}

export function stepFieldsDlg(pid: string, proc: string, stepId: string): void {
  /* Undo, or data loaded again, replaces the objects: find the step by id every time. */
  function find(): Found | null {
    const p = findP(pid) as Project | null;
    const pr = p && procById(p, proc);
    const index = pr ? pr.steps.findIndex((x) => x.id === stepId) : -1;
    return p && pr && index >= 0 && canEditFields(p)
      ? { p, pr, step: pr.steps[index], index }
      : null;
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
      dhead(
        esc(first.pr.name),
        'Trường của bước ' +
          (first.index + 1) +
          (first.step.title ? ' · ' + esc(first.step.title) : ''),
      ) +
      '<div class="db"></div><div class="df"><button type="button" class="btn pri" data-sf="done">Xong</button></div></div>',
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
    JSON.stringify(fieldsOf(f.step).map((x) => [x, countValues(f.p, x.id)]));

  const countText = (n: number) =>
    '<span class="sfcount">' + (n ? n + ' giá trị' : 'chưa có') + '</span>';
  const button = (act: string, label: string, mark: string) =>
    '<button type="button" class="btn sm" data-sf="' +
    act +
    '">' +
    icon(mark) +
    label +
    '</button>';

  function rowHtml(field: { id: string; name: string; unit: string }, count: number): string {
    const locked = count > 0;
    return (
      '<div class="sfrow" data-id="' +
      esc(field.id) +
      '"><button type="button" class="sfgrip" data-sf="grip">⋮⋮</button>' +
      '<input class="ipt sfname" translate="no" value="' +
      esc(field.name) +
      '" placeholder="Tên trường" autocomplete="off">' +
      '<input class="ipt sfunit" translate="no" value="' +
      esc(field.unit) +
      '" placeholder="Đơn vị" autocomplete="off"' +
      (locked ? ' readonly title="' + ERRORS['unit-locked'] + '"' : '') +
      '>' +
      countText(count) +
      (locked ? button('hide', 'Ẩn', 'eye-off') : button('del', 'Xóa', 'trash')) +
      '<small class="sferr" role="alert" hidden></small></div>'
    );
  }

  function hiddenHtml(field: StepField, count: number): string {
    return (
      '<li data-id="' +
      esc(field.id) +
      '"><span class="sfold" translate="no"><b>' +
      esc(field.name) +
      '</b>' +
      (field.unit ? '<i>' + esc(field.unit) + '</i>' : '') +
      '</span>' +
      countText(count) +
      (count ? '' : button('del', 'Xóa', 'trash')) +
      '<button type="button" class="btn sm" data-sf="show">Hiện lại</button></li>'
    );
  }

  function paint(): void {
    const f = find();
    if (!f) return lost();
    const count = (id: string) => countValues(f.p, id);
    const active = activeFields(f.step);
    const hidden = fieldsOf(f.step).filter((x) => x.hidden);
    for (const id of typed.keys())
      if (id !== DRAFT && !active.some((x) => x.id === id)) typed.delete(id);
    const shown = active.map((x) => ({ ...x, ...typed.get(x.id) }));
    const draft = typed.get(DRAFT);
    const list =
      shown.map((x) => rowHtml(x, count(x.id))).join('') +
      (draft ? rowHtml({ ...draft, id: DRAFT }, 0) : '');
    body.innerHTML =
      (list
        ? '<div class="sflist">' + list + '</div>'
        : '<p class="sfempty">Bước này chưa có trường riêng.</p>') +
      '<div class="sftools">' +
      button('add', 'Thêm trường', 'plus') +
      '<button type="button" class="btn sm" data-sf="copy" aria-haspopup="menu"' +
      (sources(f).length ? '' : ' disabled title="Chưa có bước nào khác có trường"') +
      '>' +
      icon('copy') +
      'Chép từ bước khác</button></div>' +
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
          hidden.map((x) => hiddenHtml(x, count(x.id))).join('') +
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
    const items = suggestFields(f.step, catalog);
    box.hidden = !items.length;
    box.innerHTML = items.length
      ? '<small>Từ danh mục của lab</small>' +
        items
          .map(
            (x) =>
              '<button type="button" class="btn sm" data-sf="pick" data-cat="' +
              esc(x.id) +
              '">' +
              icon('plus') +
              '<span translate="no">' +
              esc(x.unit ? x.name + ' · ' + x.unit : x.name) +
              '</span></button>',
          )
          .join('')
      : '';
  }

  function pick(id: string): void {
    const f = find();
    if (!f) return lost();
    const item = catalog.find((x) => x.id === id);
    if (!item) return;
    notice = '';
    const error = addField(f.step, item, uid);
    if (error) notice = ERRORS[error];
    else
      done(
        f,
        'Đã thêm trường',
        'Thêm trường <b>' + esc(item.name) + '</b> vào bước ' + (f.index + 1),
      );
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
    toast('Bước này không còn, hoặc bạn không còn quyền sửa');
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
      const error = addField(f.step, draft, () => (newId = uid()));
      if (error) typed.set(DRAFT, { ...draft, error });
      else {
        typed.delete(DRAFT);
        row.dataset.id = newId;
        done(
          f,
          'Đã thêm trường',
          'Thêm trường <b>' + esc(draft.name.trim()) + '</b> vào bước ' + (f.index + 1),
        );
      }
    } else {
      const field = fieldsOf(f.step).find((x) => x.id === id);
      if (!field) return;
      const before = field.name + '\n' + field.unit;
      if (draft.name + '\n' + draft.unit === before) typed.delete(id);
      else {
        const error = editField(f.p, f.step, id, draft);
        if (error) typed.set(id, { ...draft, error });
        else {
          typed.delete(id);
          if (field.name + '\n' + field.unit !== before) done(f, 'Đã sửa trường');
        }
      }
    }
    number();
  }
  const commitAll = () => rows().forEach(commit);

  function add(): void {
    const f = find();
    if (!f) return lost();
    notice = '';
    if (!typed.has(DRAFT)) {
      if (fieldsOf(f.step).length >= FIELDS_MAX) notice = ERRORS.full;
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
    if (id !== DRAFT && !removeField(f.p, f.step, id)) done(f, 'Đã xóa trường');
    paint();
    focusTool('add');
  }

  function setHidden(id: string, hidden: boolean): void {
    const f = find();
    if (!f) return lost();
    const field = fieldsOf(f.step).find((x) => x.id === id);
    if (field && !setFieldHidden(f.step, id, hidden))
      if (hidden)
        done(
          f,
          'Đã ẩn trường',
          'Ẩn trường <b>' + esc(field.name) + '</b> khỏi bước ' + (f.index + 1),
        );
      else done(f, 'Đã hiện lại trường');
    paint();
    if (hidden) focusTool('add');
    else rowOf(id)?.querySelector<HTMLElement>('.sfname')!.focus();
  }

  function move(id: string, to: number): void {
    const f = find();
    if (!f) return lost();
    if (moveField(f.step, id, to)) {
      done(f, 'Đã đổi thứ tự trường');
      paint();
    }
    const grip = rowOf(id)?.querySelector<HTMLElement>('.sfgrip');
    grip?.focus();
    grip?.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- copy from another step ---------- */

  function sources(f: Found): { pr: Process; step: ProcessStep; index: number }[] {
    return f.p.processes.flatMap((pr) =>
      pr.steps
        .map((step, index) => ({ pr, step, index }))
        .filter((x) => x.step.id !== stepId && activeFields(x.step).length),
    );
  }

  function copyMenu(opener: HTMLElement): void {
    const f = find();
    if (!f) return lost();
    const items: MenuItem[] = [];
    let last = '';
    for (const x of sources(f)) {
      if (f.p.processes.length > 1 && x.pr.id !== last) items.push({ heading: x.pr.name });
      last = x.pr.id;
      items.push({
        label: 'Bước ' + (x.index + 1) + (x.step.title ? ' · ' + x.step.title : ''),
        icon: 'i-copy',
        act: 'pstepFieldsCopy',
        data: { ps: x.step.id },
      });
    }
    const at = opener.getBoundingClientRect();
    openContextMenu(items, at.left, at.bottom + 4, { label: 'Chép từ bước khác', opener });
  }

  copyInto = (fromStep) => {
    const f = find();
    if (!f) return lost();
    const from = sources(f).find((x) => x.step.id === fromStep);
    if (!from) return paint();
    const result = copyFields(from.step, f.step, uid);
    if (!result.ok) notice = 'Không chép trường nào vì bước sẽ có hơn ' + FIELDS_MAX + ' trường';
    else {
      notice = result.skipped ? 'Bỏ qua ' + result.skipped + ' trường trùng tên' : '';
      if (result.added)
        done(
          f,
          'Đã chép ' + result.added + ' trường',
          'Chép ' + result.added + ' trường vào bước ' + (f.index + 1),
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
    Array.from(document.querySelectorAll<HTMLElement>('#view [data-act="pstepFields"]'))
      .find((b) => b.dataset.ps === stepId)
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
