import { iconSvg } from '../ui/icon';
import { notice } from '../ui/dialog';
import { signedOut } from './logout';
import { canEdit, visibleIds, flatten, type Model } from '../access/project-access-pure';
import { request, type Workspace } from '../lib/api';
import { auth } from '../lib/auth';
import { allTrash } from '../lib/trash';
import { translateText } from '../lib/i18n';
import { esc } from '../lib/text';
import { workspaceIdFromLocation } from '../lib/urls';
import { SIDEBAR_ACTION, type SidebarAction } from './sidebar-html';
import { chooseProjectPlace } from './new-project';
import { bindTree, showTreeMenu, type TreeHost } from './project-tree';
import { treeRows, type TreeProject } from './tree-rows';
import { loadPlaces, rememberFolds, withPlaces } from './place-groups';
import { ownerSuffix, sharedOwner, type Place } from './place-groups-html';

/** The shared sidebar on a page without the workspace screen: same rows, each one opens the workspace. Read only. */

const $ = (id: string) => document.getElementById(id)!;
const base = () => document.querySelector<HTMLElement>('.nav')?.dataset.base || '/me';
export const openWorkspace = (path = '') => {
  location.href = base() + path;
};
const projectPath = (id: string) => '/projects/' + encodeURIComponent(id);
/** Changing projects is done on the workspace screen, which owns saving: open it and run the action there. */
const openWith = (action: SidebarAction) => {
  sessionStorage.setItem(SIDEBAR_ACTION, JSON.stringify(action));
  openWorkspace(action.pid ? projectPath(action.pid) : '');
};

let projects: TreeProject[] = [];
let places: Place[] | null = null;
let shown: (id: string) => boolean = () => true;
let mayEdit: (id: string) => boolean = () => false;
let opening: ReturnType<typeof setTimeout> | undefined;
const treeHost: TreeHost = {
  projects: () => projects,
  canEdit: (id) => mayEdit(id),
  // Wait out a possible double-click, which renames instead of opening.
  open(id) {
    clearTimeout(opening);
    opening = setTimeout(() => openWorkspace(projectPath(id)), mayEdit(id) ? 250 : 0);
  },
  rename(pid) {
    clearTimeout(opening);
    openWith({ act: 'renameTree', pid });
  },
};

/** Leave for the sign-in page only when the session is really over; otherwise say so and stay. */
async function logout(): Promise<void> {
  if (await signedOut(() => auth.logout())) {
    location.href = '/login?out=1';
    return;
  }
  // On a phone the open sidebar would cover the message.
  for (const id of ['upop', 'side', 'sidescrim']) $(id).classList.remove('on');
  notice($('view'), translateText('Không đăng xuất được. Hãy thử lại.'), true);
  window.scrollTo(0, 0);
}

export function showUser(name: string, lab?: string): void {
  $('upName').textContent = name;
  $('upAv').textContent = name.trim().charAt(0).toUpperCase();
  $('upLab').textContent = lab ? 'researcher · ' + lab : 'researcher';
}

/** Archived roots; their sub-projects are not counted again. Same rule as the workspace screen. */
const archivedCount = (list: TreeProject[]): number =>
  list.reduce((n, p) => n + (p.archived ? 1 : archivedCount(p.children ?? [])), 0);

function drawTree(visible: (id: string) => boolean): void {
  shown = visible;
  const owner = ownerSuffix(sharedOwner(places, base()));
  $('tree').innerHTML =
    withPlaces(
      places,
      base(),
      treeRows(projects, {
        visible,
        canEdit: mayEdit,
        t: translateText,
        name: (p) => {
          // Names the app gave keep translating; typed names show as written.
          const own = /^Dự án( mới( \d+)?)?$/.test(p.name) ? '' : ' translate="no"';
          return `<span class="nm"><span${own}>${esc(own ? p.name : translateText(p.name))}</span>${owner}</span>`;
        },
      }),
    ) +
    '<button class="addp" data-act="addRoot">' +
    iconSvg('plus', { style: 'width:11.2px;height:11.2px' }) +
    `${translateText('Dự án mới')}</button>`;
}

type Loaded = {
  data: (Workspace & { open?: { tree?: boolean } }) | null;
  role: Model['wsRole'];
  workspaceId: string;
};
let pending: Promise<(Loaded & { query: string }) | null> | null = null;

/** The workspace this page belongs to, read once for the sidebar and the top bar. Null while redirecting. */
export function readWorkspace(): Promise<(Loaded & { query: string }) | null> {
  pending ??= workspaceIdFromLocation().then(async (located) => {
    if (located.redirected) return null;
    const query = located.id ? `?workspace=${encodeURIComponent(located.id)}` : '';
    return { ...(await request<Loaded>('/workspace' + query)), query };
  });
  return pending;
}

async function loadProjects(): Promise<void> {
  const loaded = await readWorkspace();
  if (!loaded) return;
  const { query } = loaded;
  projects = (loaded.data?.projects ?? []) as unknown as TreeProject[];
  // Everything is listed read only until the permissions arrive.
  drawTree(() => true);
  const expanded = loaded.data?.open?.tree !== false;
  $('tree').classList.toggle('open', expanded);
  $('nvProject').classList.toggle('open', expanded);
  $('archN').textContent = String(archivedCount(projects));
  $('trashN').textContent = String(allTrash(projects).length);
  // Narrow the list to my projects and followed ones, and drop "Workspace" for a lone user, as the workspace screen does.
  const [me, access, follows, people] = await Promise.all([
    auth.restore(),
    request<{ members: Model['members']; canManage: boolean }>('/projects/access' + query),
    request<{ projectIds: string[] }>('/project-follows' + query),
    request<{ people: unknown[] }>('/workspace-people' + query),
  ]);
  if (people.people.length < 2) $('nvWs').style.display = 'none';
  if (!me) return;
  const model: Model = {
    me: me.id,
    wsRole: loaded.role,
    privileged: access.canManage,
    members: access.members,
    follows: follows.projectIds,
    requested: [],
  };
  const nodes = flatten(projects);
  const visible = visibleIds(model, nodes);
  mayEdit = (id) => canEdit(model, nodes, id);
  drawTree((id) => visible.has(id));
}

export async function bindPageSidebar(): Promise<void> {
  const side = $('side');
  if (/\/members$/.test(location.pathname)) $('membersLink').classList.add('on');
  bindTree($('tree'), treeHost);
  rememberFolds($('tree'));
  // The menu sits outside the sidebar; its items carry the action and the project.
  document.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>('.ctxmenu [data-act]');
    if (item) openWith({ act: item.dataset.act!, pid: item.dataset.pid });
  });
  side.addEventListener('click', (event) => {
    const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-go],[data-act],#avBtn');
    if (!hit) return;
    const act = hit.dataset.act;
    if (hit.id === 'avBtn') $('upop').classList.toggle('on');
    else if (hit.dataset.go) openWorkspace(hit.dataset.go === 'menu' ? '' : '/' + hit.dataset.go);
    else if (act === 'treeMenu') {
      const box = hit.getBoundingClientRect();
      showTreeMenu(treeHost, hit.closest<HTMLElement>('.tn')!, box.left, box.bottom + 4, hit);
    } else if (act === 'toggleTree') {
      $('tree').classList.toggle('open', hit.classList.toggle('open'));
    } else if (act === 'settings' || act === 'profile') location.href = '/me/settings';
    else if (act === 'help') openWith({ act });
    else if (act === 'addRoot')
      void chooseProjectPlace({
        opener: hit,
        current: base(),
        create: () => openWith({ act: 'createRoot' }),
        fail: (message) =>
          notice(document.querySelector('main') ?? document.body, translateText(message), true),
      });
    else if (act === 'logout') void logout();
  });
  document.addEventListener('click', (event) => {
    if (!(event.target as HTMLElement).closest('#upop,#avBtn')) $('upop').classList.remove('on');
  });
  // The "G M" shortcuts the rows advertise.
  let g = 0;
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (target.closest('input,textarea,select,[contenteditable],dialog')) return;
    if (event.key === 'g') {
      g = Date.now();
      return;
    }
    const view = ({ m: '', c: '/calc', h: '/chart', e: '/export' } as Record<string, string>)[
      event.key
    ];
    if (view !== undefined && Date.now() - g < 900) openWorkspace(view);
    g = 0;
  });
  try {
    await loadProjects();
    places = await loadPlaces();
    drawTree(shown);
  } catch {
    /* the sidebar works without the project list */
  }
}
