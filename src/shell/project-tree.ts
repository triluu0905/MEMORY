import { openContextMenu } from '../ui/context-menu';
import { translateText } from '../lib/i18n';
import { treeMenuItems, type TreeProject } from './tree-rows';

/** The one project tree of the sidebar: how a row is opened, renamed and offered its menu.
 *  The workspace screen and the other pages each say what those do. */
export type TreeHost = {
  projects: () => TreeProject[];
  canEdit: (id: string) => boolean;
  open: (id: string) => void;
  rename: (id: string, row: HTMLElement) => void;
};

export function showTreeMenu(
  host: TreeHost,
  row: HTMLElement,
  x: number,
  y: number,
  opener: HTMLElement | null,
): void {
  const pid = row.dataset.pid;
  if (!pid || !host.canEdit(pid)) return;
  row.classList.add('ctx');
  const items = treeMenuItems(host.projects(), pid).map((item) =>
    item.label ? { ...item, label: translateText(item.label) } : item,
  );
  openContextMenu(items, x, y, {
    label: translateText('Tùy chọn dự án'),
    opener,
    onClose: () => row.classList.remove('ctx'),
  });
}

/** Click or Enter opens, double-click renames, right-click and long-press open the menu. */
export function bindTree(tree: HTMLElement, host: TreeHost): void {
  const rowOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>('.tn');
  const within = (event: Event, selector: string) =>
    Boolean((event.target as HTMLElement).closest(selector));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  const cancel = () => clearTimeout(timer);

  /* Swallow the click that follows a long-press so the row does not open. */
  tree.addEventListener(
    'click',
    (event) => {
      if (!pressed) return;
      pressed = false;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
  tree.addEventListener('click', (event) => {
    const row = rowOf(event);
    if (row && !within(event, '[data-act],input')) host.open(row.dataset.pid!);
  });
  tree.addEventListener('keydown', (event) => {
    const row = rowOf(event);
    if (row && event.target === row && event.key === 'Enter') host.open(row.dataset.pid!);
  });
  tree.addEventListener('dblclick', (event) => {
    const row = rowOf(event);
    if (row && !within(event, '[data-act],input') && host.canEdit(row.dataset.pid!))
      host.rename(row.dataset.pid!, row);
  });
  tree.addEventListener('contextmenu', (event) => {
    const row = rowOf(event);
    if (!row || within(event, 'input') || !host.canEdit(row.dataset.pid!)) return;
    event.preventDefault();
    showTreeMenu(host, row, event.clientX, event.clientY, null);
  });
  /* Long-press opens the same menu on touch screens. */
  tree.addEventListener(
    'touchstart',
    (event) => {
      const row = rowOf(event);
      if (!row || within(event, 'input,button')) return;
      pressed = false;
      const { clientX, clientY } = event.touches[0]!;
      cancel();
      timer = setTimeout(() => {
        if (!host.canEdit(row.dataset.pid!)) return;
        pressed = true;
        showTreeMenu(host, row, clientX, clientY, null);
      }, 500);
    },
    { passive: true },
  );
  for (const name of ['touchmove', 'touchend', 'touchcancel'])
    tree.addEventListener(name, cancel, { passive: true });
}
