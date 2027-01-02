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
import { bindTree, showTreeMenu as showMenu, type TreeHost } from '../../shell/project-tree';
import { treeRows } from '../../shell/tree-rows';
import type { Project } from '../../lib/workspace-types';
import { loadPlaces, rememberFolds, withPlaces } from '../../shell/place-groups';
import { ownerSuffix, sharedOwner, type Place } from '../../shell/place-groups-html';
import { workspaceBase } from '../../lib/urls';
import { flushPendingSave } from '../core/state';
import { toast } from '../core/feedback';
/* ---------- sidebar ---------- */
const treeHost: TreeHost = {
  projects: () => S.projects,
  canEdit: paCanEdit,
  open(id) {
    // Opening the project already on screen would redraw the tree, and the double-click to rename
    // would then land on a removed row.
    if (!(route.v === 'project' && route.id === id)) go('project', id);
    closeSide();
  },
  rename: (id, row) => startRename(id, row),
};
// A redraw while a name is being typed would remove the field, for example when loading finishes.
let renaming = false;
let places: Place[] | null = null;
function renderTree() {
  if (renaming) return;
  const base = workspaceBase();
  const owner = ownerSuffix(sharedOwner(places, base));
  $('tree').innerHTML =
    withPlaces(
      places,
      base,
      treeRows(S.projects, {
        visible: paVisible,
        canEdit: paCanEdit,
        current: route.v === 'project' ? route.id : null,
        name: (p) => '<span class="nm"><span>' + esc(p.name) + '</span>' + owner + '</span>',
      }),
    ) +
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
  // A row inside a folded group would take the typing unseen.
  el.closest('details')?.setAttribute('open', '');
  var inp = document.createElement('input');
  // The page never translates the field being typed in, so a name the app gave is translated here.
  const shown = translateText(p.name);
  inp.value = shown;
  nm.replaceWith(inp);
  renaming = true;
  inp.focus();
  inp.select();
  // Redrawing the tree removes the input, which fires blur: without this, Escape still saved the typed name.
  let finished = false;
  var done = function (ok: boolean) {
    if (finished) return;
    finished = true;
    renaming = false;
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
bindTree($('tree'), treeHost);
rememberFolds($('tree'));
/* Another place is another page: write what is waiting before leaving this one. */
$('tree').addEventListener('click', (event: MouseEvent) => {
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a.tn-link');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  flushPendingSave();
  void window.MemoryWorkspace.flush().then((saved: boolean) => {
    if (saved) location.href = link.href;
    else toast('Chưa lưu được thay đổi ở đây nên chưa chuyển nơi. Thử lại.');
  });
});
void loadPlaces()
  .then((list) => {
    places = list;
    // Before the first draw there is nothing to redraw; that draw will use the list.
    if ($('tree').firstChild) renderTree();
  })
  .catch(() => {
    /* the open place still lists its projects */
  });

function siblingsOf(id: string): Project[] {
  var par = parentOf(id);
  return par ? par.children : S.projects;
}
function showTreeMenu(row: HTMLElement, x: number, y: number, opener: HTMLElement | null) {
  showMenu(treeHost, row, x, y, opener);
}

export { renderTree, startRename, siblingsOf, showTreeMenu };
