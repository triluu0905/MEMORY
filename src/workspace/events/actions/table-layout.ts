// Actions of the table layout editor (specs/table-layout, step 4). They change the person's own view only:
// nothing here calls save() or touches the project.

import { register } from '.';
import { auth } from '../../../lib/auth';
import { translateText as t } from '../../../lib/i18n';
import {
  PADDING,
  TEXT_SIZE,
  WIDTH,
  arrangeColumns,
  columnRefOf,
  emptyLayout,
  hideColumn,
  moveColumn,
  refKey,
  setColumn,
  setTable,
  showColumn,
  startLayout,
  type ColumnRef,
  type Layout,
} from '../../../lib/table-layout';
import { confirmAction } from '../../../ui/dialog';
import { toast } from '../../core/feedback';
import { route } from '../../core/route';
import { S } from '../../core/state';
import { columnAt, drawnColumns, repaint, travelLayout } from '../../project/table-layout-bar';
import {
  changeEdit,
  editing,
  endEdit,
  ownLayout,
  pickColumn,
  saveLayout,
  startEdit,
} from '../../project/table-layout-store';
import { FIELD_COL, wsHidden } from '../../project/table-columns';
import { activeFields, fieldColumns } from '../../../lib/step-fields';
import type { Project } from '../../../lib/workspace-types';

const NOT_KEPT = 'Không lưu được bố cục trên trình duyệt này.';
/** The keys of "Tùy chỉnh" (table-columns.ts) by the names a layout uses. */
const CHOSEN: Record<string, ColumnRef> = {
  '3': { id: 'method' },
  '4': { id: 'chemicals' },
  '5': { id: 'concentration' },
  '6': { id: 'condition' },
  '7': { id: 'result' },
  '8': { id: 'images' },
  '9': { id: 'note' },
};

/** What "Tùy chỉnh" hides now, so the first edit starts from the table the person sees (R8). */
function hiddenNow(p: Project): ColumnRef[] {
  return wsHidden(p).flatMap((key) =>
    key === FIELD_COL
      ? fieldColumns(
          p.processes.flatMap((pr) => pr.steps.filter((s) => activeFields(s).length)),
        ).map((c) => columnRefOf({ key: c.key, name: c.name, unit: c.unit }))
      : CHOSEN[key]
        ? [CHOSEN[key]]
        : [],
  );
}

const edit = (next: (now: Layout) => Layout, fallback?: string) => {
  changeEdit(next);
  repaint(fallback);
};

register('tlayOpen', ({ p }) => {
  if (!p || !auth.features().tableLayout) return;
  startEdit(p.id, ownLayout(p.id) ?? startLayout(hiddenNow(p), !!S.open.wsDense));
  S.open.wsTools = false;
  repaint('done');
});

register('tlayDone', () => {
  const kept = endEdit(true);
  repaint('tools');
  if (!kept) toast(NOT_KEPT);
});

register('tlayCancel', () => {
  endEdit(false);
  repaint('tools');
});

register('tlayReset', async ({ p }) => {
  if (!p) return;
  const sure = await confirmAction({
    title: t('Về mặc định'),
    message: t('Bảng trở về mặc định và bố cục đang dùng bị xóa.'),
    submit: t('Về mặc định'),
    cancel: t('Giữ nguyên'),
  });
  if (!sure) return;
  const kept = saveLayout(p.id, emptyLayout());
  S.open.wsTools = false;
  repaint('tools');
  if (!kept) toast(NOT_KEPT);
});

register('tlayUndo', () => travelLayout(true));
register('tlayRedo', () => travelLayout(false));

register('tlaySel', ({ b }) => {
  pickColumn(Number(b.dataset.c));
  repaint();
});

register('tlayMove', ({ b }) => {
  const now = editing()?.now;
  const column = columnAt(Number(b.dataset.c));
  if (!now || !column) return;
  const shown = arrangeColumns(now, drawnColumns()).map((s) => s.column);
  // Columns sharing one name move together (R20), so the neighbour is the next one with another name.
  const key = refKey(columnRefOf(column));
  const step = Number(b.dataset.d);
  let i = shown.indexOf(column);
  do i += step;
  while (shown[i] && refKey(columnRefOf(shown[i]!)) === key);
  const to = shown[i];
  if (to) edit((l) => moveColumn(l, drawnColumns(), column, to), `sel-${b.dataset.c}`);
});

register('tlayHide', ({ b }) => {
  const column = columnAt(Number(b.dataset.c));
  if (column) edit((l) => hideColumn(l, column), `show-${b.dataset.c}`);
});

register('tlayShow', ({ b }) => {
  const column = columnAt(Number(b.dataset.c));
  if (column) edit((l) => showColumn(l, column), `sel-${b.dataset.c}`);
});

register('tlayClear', ({ b }) => {
  const k = b.dataset.k === 'header' ? 'header' : 'background';
  edit((l) => setTable(l, { [k]: undefined }), k);
});

/* ---------- typed values ---------- */

/** Empty means the default look; a number outside its range is brought to the nearest end. */
function within(text: string, [min, max]: readonly [number, number]): number | undefined {
  const n = Math.round(Number(text));
  return text.trim() && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
}

function typed(name: string, value: string): void {
  const picked = editing()?.picked;
  const column = picked === null || picked === undefined ? undefined : columnAt(picked);
  changeEdit((l) => {
    if (name === 'padding') return setTable(l, { padding: within(value, PADDING) });
    if (name === 'size') return setTable(l, { size: within(value, TEXT_SIZE) });
    if (name === 'background' || name === 'header') return setTable(l, { [name]: value });
    if (name === 'lines' && (value === 'all' || value === 'rows' || value === 'none'))
      return setTable(l, { lines: value });
    if (!column) return l;
    if (name === 'label') return setColumn(l, column, { label: value });
    if (name === 'width') return setColumn(l, column, { width: within(value, WIDTH) });
    if (name === 'align')
      return setColumn(l, column, {
        align: value === 'left' || value === 'center' || value === 'right' ? value : undefined,
      });
    return l;
  });
}

// A redraw between mousedown and click would swallow the click that ended the typing, so it waits for it.
let pressed = false;
let waiting = false;
const later = () => setTimeout(() => repaint());
document.addEventListener('pointerdown', () => (pressed = true), true);
for (const type of ['pointerup', 'pointercancel'])
  document.addEventListener(
    type,
    () => {
      pressed = false;
      if (waiting) later();
      waiting = false;
    },
    true,
  );
document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement;
  const name = el.dataset?.tlay;
  if (!name || !editing()) return;
  typed(name, el.value);
  if (pressed) waiting = true;
  else later();
});

/* ---------- dragging a header ---------- */

const DRAG = 'text/x-memory-column';
const headerAt = (e: Event) =>
  (e.target as HTMLElement).closest?.('th')?.querySelector<HTMLElement>('[data-act="tlaySel"]');
document.addEventListener('dragstart', (e) => {
  const b = (e.target as HTMLElement).closest?.<HTMLElement>('.tlh-n[draggable]');
  if (b && e.dataTransfer) e.dataTransfer.setData(DRAG, b.dataset.c || '');
});
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes(DRAG) && headerAt(e)) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  const to = headerAt(e);
  if (!to || !e.dataTransfer?.types.includes(DRAG)) return;
  e.preventDefault();
  const from = columnAt(Number(e.dataTransfer.getData(DRAG)));
  const onto = columnAt(Number(to.dataset.c));
  if (from && onto) edit((l) => moveColumn(l, drawnColumns(), from, onto));
});

// Leaving the project's table drops an unfinished edit, as "Hủy" does.
addEventListener('routechange', () => {
  const now = editing();
  if (now && (route.v !== 'project' || route.id !== now.pid || (route.tab && route.tab !== 'work')))
    endEdit(false);
});
