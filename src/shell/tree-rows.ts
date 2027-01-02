import { iconSvg } from '../ui/icon.js';
import { esc } from '../lib/text.js';
import type { MenuItem } from '../ui/context-menu.js';

/** What the project tree of the sidebar shows and offers, without the DOM. project-tree.ts binds it. */
export type TreeProject = {
  id: string;
  name: string;
  status?: string;
  archived?: unknown;
  children?: TreeProject[];
};
export type RowOptions = {
  visible: (id: string) => boolean;
  canEdit: (id: string) => boolean;
  current?: string | null;
  /** The name span: each screen has its own way to keep a typed name untranslated. */
  name: (project: TreeProject) => string;
  /** Translates the fixed words of a row. */
  t?: (text: string) => string;
};

export function treeRows(list: TreeProject[], options: RowOptions): string {
  const t = options.t ?? ((text: string) => text);
  return list
    .filter((p) => !p.archived && options.visible(p.id))
    .map((p) => {
      const edit = options.canEdit(p.id);
      const children = treeRows(p.children ?? [], options);
      return (
        `<div class="tn${options.current === p.id ? ' on' : ''}" data-pid="${esc(p.id)}" tabindex="0" role="link"` +
        (edit ? ` title="${t('Nhấp đúp để đổi tên')}"` : '') +
        `><i class="dot${p.status === 'done' ? ' done' : ''}"></i>${options.name(p)}` +
        (edit
          ? `<span class="ac"><button data-act="treeMenu" data-pid="${esc(p.id)}" aria-label="${t('Tùy chọn dự án')}" aria-haspopup="menu">${iconSvg('dots')}</button></span>`
          : `<span class="pa-ro" title="${t('Chỉ xem')}">👁</span>`) +
        '</div>' +
        (children ? `<div class="tree">${children}</div>` : '')
      );
    })
    .join('');
}

/** The list a project sits in: its parent's children, or the top level. */
export function siblingsIn(list: TreeProject[], id: string): TreeProject[] | null {
  if (list.some((p) => p.id === id)) return list;
  for (const p of list) {
    const found = siblingsIn(p.children ?? [], id);
    if (found) return found;
  }
  return null;
}

export function treeMenuItems(projects: TreeProject[], pid: string): MenuItem[] {
  const list = siblingsIn(projects, pid);
  if (!list) return [];
  const i = list.findIndex((p) => p.id === pid);
  const done = list[i]!.status === 'done';
  const data = { pid };
  return [
    { label: 'Thêm dự án con', icon: 'i-sub', act: 'addChild', data },
    { label: 'Đổi tên', icon: 'i-edit', act: 'renameTree', data },
    { separator: true },
    {
      label: done ? 'Mở lại' : 'Đánh dấu hoàn thành',
      icon: done ? 'i-reset' : 'i-ok',
      act: 'toggleDone',
      data,
    },
    { label: 'Lưu trữ', icon: 'i-archive', act: 'archive', data },
    { label: 'Lên', icon: 'i-up', act: 'moveUp', data, disabled: i <= 0 },
    { label: 'Xuống', icon: 'i-arrow-down', act: 'moveDown', data, disabled: i >= list.length - 1 },
    { separator: true },
    { label: 'Xóa dự án', icon: 'i-trash', act: 'delProject', data, danger: true },
  ];
}
