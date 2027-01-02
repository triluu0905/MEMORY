import { translateText } from '../../lib/i18n';
import { iconSvg } from '../../ui/icon';
import { allTrash } from '../../lib/trash';
import { paCanEdit, paSolo, paVisible } from '../../access/project-access-ui';
import { go, route } from '../core/route';
import { $, esc } from '../core/util';
import { S, save } from '../core/state';
import { archived, findP, inArchive, parentOf, touch } from '../core/tree';
import { render } from '../core/render';
import { closeSide } from './topbar';
import { openContextMenu } from '../../ui/context-menu';
import type { MenuItem } from '../../ui/context-menu';
import type { Project } from '../../lib/workspace-types';
/* ---------- sidebar ---------- */
function renderTree() {
  function node(p: Project): string {
    if (p.archived || !paVisible(p.id)) return '';
    var ed = paCanEdit(p.id);
    var on = route.v === 'project' && route.id === p.id;
    return (
      '<div class="tn' +
      (on ? ' on' : '') +
      '" data-pid="' +
      esc(p.id) +
      '"' +
      (ed ? ' title="Nhấp đúp để đổi tên"' : '') +
      '><i class="dot' +
      (p.status === 'done' ? ' done' : '') +
      '"></i><span class="nm">' +
      esc(p.name) +
      '</span>' +
      (ed
        ? '<span class="ac"><button data-act="treeMenu" data-pid="' +
          esc(p.id) +
          '" aria-label="Tùy chọn dự án" aria-haspopup="menu">' +
          iconSvg('dots') +
          '</button></span>'
        : '<span class="pa-ro" title="Chỉ xem">👁</span>') +
      '</div>' +
      (p.children && p.children.length
        ? '<div class="tree">' + p.children.map(node).join('') + '</div>'
        : '')
    );
  }
  $('tree').innerHTML =
    S.projects.map(node).join('') +
    '<button class="addp" data-act="addRoot">' +
    iconSvg('plus', { style: 'width:11.2px;height:11.2px' }) +
    'Dự án mới</button>';
  var open = S.open.tree !== false;
  $('tree').classList.toggle('open', open);
  $('nvProject').classList.toggle('open', open);
  document.querySelectorAll<HTMLElement>('.nv[data-go]').forEach(function (b) {
    b.classList.toggle('on', b.dataset.go === route.v);
  });
  var cpA = route.v === 'project' ? findP(route.id) : null,
    inA = inArchive(cpA);
  $('nvProject').classList.toggle('on', route.v === 'project' && !inA);
  $('nvArch').classList.toggle('on', route.v === 'archive' || inA);
  $('archN').textContent = String(archived().length);
  $('nvTrash').classList.toggle('on', route.v === 'trash');
  $('trashN').textContent = String(allTrash(S.projects).length);
  $('nvWs').style.display = paSolo() && route.v !== 'workspace' ? 'none' : '';
}
function startRename(pid: string | undefined, el: Element) {
  const p = findP(pid);
  if (!p) return;
  var nm = el.querySelector('.nm');
  if (!nm) return;
  var inp = document.createElement('input');
  // The page never translates the field being typed in, so a name the app gave is translated here.
  const shown = translateText(p.name);
  inp.value = shown;
  nm.replaceWith(inp);
  inp.focus();
  inp.select();
  // Redrawing the tree removes the input, which fires blur: without this, Escape still saved the typed name.
  let finished = false;
  var done = function (ok: boolean) {
    if (finished) return;
    finished = true;
    if (ok && inp.value.trim()) {
      if (inp.value !== shown) p.name = inp.value.trim();
      touch(p);
      save();
    }
    renderTree();
    if (route.v === 'project') render();
  };
  inp.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') done(true);
    if (e.key === 'Escape') done(false);
  });
  inp.addEventListener('blur', function () {
    done(true);
  });
}
$('tree').addEventListener('click', function (e: MouseEvent) {
  var b = (e.target as HTMLInputElement).closest('[data-act]');
  if (b) return;
  var n = (e.target as HTMLInputElement).closest('.tn');
  if (n && !(e.target as HTMLInputElement).closest('input')) {
    // Opening the project already on screen would redraw the tree, and the double-click to rename
    // would then land on a removed row.
    if (!(route.v === 'project' && route.id === n.dataset.pid)) go('project', n.dataset.pid);
    closeSide();
  }
});
$('tree').addEventListener('dblclick', function (e: MouseEvent) {
  var n = (e.target as HTMLInputElement).closest('.tn');
  if (n && paCanEdit(n.dataset.pid!)) startRename(n.dataset.pid, n);
});

/* ---------- project context menu (right-click, long-press, ⋯ button) ---------- */
function siblingsOf(id: string): Project[] {
  var par = parentOf(id);
  return par ? par.children : S.projects;
}
function treeMenuItems(pid: string): MenuItem[] {
  var p = findP(pid);
  if (!p) return [];
  var list = siblingsOf(pid),
    i = list.indexOf(p),
    done = p.status === 'done';
  return [
    { label: 'Thêm dự án con', icon: 'i-sub', act: 'addChild', data: { pid: pid } },
    { label: 'Đổi tên', icon: 'i-edit', act: 'renameTree', data: { pid: pid } },
    { separator: true },
    {
      label: done ? 'Mở lại' : 'Đánh dấu hoàn thành',
      icon: done ? 'i-reset' : 'i-ok',
      act: 'toggleDone',
      data: { pid: pid },
    },
    { label: 'Lưu trữ', icon: 'i-archive', act: 'archive', data: { pid: pid } },
    { label: 'Lên', icon: 'i-up', act: 'moveUp', data: { pid: pid }, disabled: i <= 0 },
    {
      label: 'Xuống',
      icon: 'i-arrow-down',
      act: 'moveDown',
      data: { pid: pid },
      disabled: i < 0 || i >= list.length - 1,
    },
    { separator: true },
    { label: 'Xóa dự án', icon: 'i-trash', act: 'delProject', data: { pid: pid }, danger: true },
  ];
}
function showTreeMenu(row: HTMLElement, x: number, y: number, opener: HTMLElement | null) {
  var pid = row.dataset.pid;
  if (!pid) return;
  row.classList.add('ctx');
  openContextMenu(treeMenuItems(pid), x, y, {
    label: 'Tùy chọn dự án',
    opener: opener,
    onClose: function () {
      row.classList.remove('ctx');
    },
  });
}
$('tree').addEventListener('contextmenu', function (e: MouseEvent) {
  var row = (e.target as HTMLElement).closest<HTMLElement>('.tn');
  if (!row || (e.target as HTMLElement).closest('input')) return;
  e.preventDefault();
  showTreeMenu(row, e.clientX, e.clientY, null);
});
/* Long-press opens the same menu on touch screens. */
var lpTimer: any = null,
  lpFired = false;
function lpCancel() {
  clearTimeout(lpTimer);
  lpTimer = null;
}
$('tree').addEventListener(
  'touchstart',
  function (e: TouchEvent) {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.tn');
    if (!row || (e.target as HTMLElement).closest('input,button')) return;
    lpFired = false;
    var t = e.touches[0],
      x = t.clientX,
      y = t.clientY;
    lpCancel();
    lpTimer = setTimeout(function () {
      lpFired = true;
      showTreeMenu(row, x, y, null);
    }, 500);
  },
  { passive: true },
);
['touchmove', 'touchend', 'touchcancel'].forEach(function (n) {
  $('tree').addEventListener(n, lpCancel, { passive: true });
});
/* Swallow the click that follows a long-press so the row does not navigate. */
$('tree').addEventListener(
  'click',
  function (e: MouseEvent) {
    if (lpFired) {
      lpFired = false;
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);

export { renderTree, startRename, siblingsOf, showTreeMenu };
