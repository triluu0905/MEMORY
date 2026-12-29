import { iconSvg } from '../ui/icon';
import { visibleIds, flatten, type Model } from '../access/project-access-pure';
import { request, type Workspace } from '../lib/api';
import { auth } from '../lib/auth';
import { allTrash } from '../lib/trash';
import { translateText } from '../lib/i18n';
import { esc } from '../lib/text';
import { workspaceIdFromLocation } from '../lib/urls';
import { SIDEBAR_ACTION } from './sidebar-html';

/** The shared sidebar on a page without the workspace screen: same rows, each one opens the workspace. Read only. */

type Item = { id: string; name: string; status?: string; archived?: unknown; children?: Item[] };

const $ = (id: string) => document.getElementById(id)!;
const base = () => document.querySelector<HTMLElement>('.nav')?.dataset.base || '/me';
const open = (path = '') => {
  location.href = base() + path;
};
const openWith = (action: string) => {
  sessionStorage.setItem(SIDEBAR_ACTION, action);
  open();
};

export function showUser(name: string, lab?: string): void {
  $('upName').textContent = name;
  $('upAv').textContent = name.trim().charAt(0).toUpperCase();
  $('upLab').textContent = lab ? 'researcher · ' + lab : 'researcher';
}

/** Archived roots; their sub-projects are not counted again. Same rule as the workspace screen. */
const archivedCount = (list: Item[]): number =>
  list.reduce((n, p) => n + (p.archived ? 1 : archivedCount(p.children ?? [])), 0);

function tree(list: Item[], shown: (id: string) => boolean): string {
  return list
    .filter((p) => !p.archived && shown(p.id))
    .map((p) => {
      // Names the app gave keep translating; typed names show as written.
      const own = /^Dự án( mới( \d+)?)?$/.test(p.name) ? '' : ' translate="no"';
      const children = tree(p.children ?? [], shown);
      return (
        `<div class="tn" data-pid="${esc(p.id)}" tabindex="0" role="link"><i class="dot${p.status === 'done' ? ' done' : ''}"></i>` +
        `<span class="nm"${own}>${esc(own ? p.name : translateText(p.name))}</span></div>` +
        (children ? `<div class="tree">${children}</div>` : '')
      );
    })
    .join('');
}

async function loadProjects(): Promise<void> {
  const located = await workspaceIdFromLocation();
  if (located.redirected) return;
  const query = located.id ? `?workspace=${encodeURIComponent(located.id)}` : '';
  const loaded = await request<{
    data: (Workspace & { open?: { tree?: boolean } }) | null;
    role: Model['wsRole'];
  }>('/workspace' + query);
  const projects = (loaded.data?.projects ?? []) as unknown as Item[];
  $('tree').innerHTML =
    tree(projects, () => true) +
    '<button class="addp" data-act="addRoot">' +
    iconSvg('plus', { style: 'width:11.2px;height:11.2px' }) +
    `${translateText('Dự án mới')}</button>`;
  const expanded = loaded.data?.open?.tree !== false;
  $('tree').classList.toggle('open', expanded);
  $('nvProject').classList.toggle('open', expanded);
  $('archN').textContent = String(archivedCount(projects));
  $('trashN').textContent = String(allTrash(projects).length);
  // Narrow the list to my projects and followed ones, and drop "Workspace" for a lone user, as the workspace screen does.
  const [me, access, follows, people] = await Promise.all([
    auth.restore(),
    request<{ members: Model['members'] }>('/projects/access' + query),
    request<{ projectIds: string[] }>('/project-follows' + query),
    request<{ people: unknown[] }>('/workspace-people' + query),
  ]);
  if (people.people.length < 2) $('nvWs').style.display = 'none';
  if (!me) return;
  const model: Model = {
    me: me.id,
    wsRole: loaded.role,
    privileged: false,
    members: access.members,
    follows: follows.projectIds,
    requested: [],
  };
  const visible = visibleIds(model, flatten(projects));
  const add = $('tree').querySelector('.addp')!.outerHTML;
  $('tree').innerHTML = tree(projects, (id) => visible.has(id)) + add;
}

export async function bindPageSidebar(): Promise<void> {
  const side = $('side');
  if (/\/members(\.html)?$/.test(location.pathname)) $('membersLink').classList.add('on');
  side.addEventListener('click', (event) => {
    const hit = (event.target as HTMLElement).closest<HTMLElement>(
      '[data-go],[data-act],.tn,#avBtn',
    );
    if (!hit) return;
    const act = hit.dataset.act;
    if (hit.id === 'avBtn') $('upop').classList.toggle('on');
    else if (hit.dataset.go) open(hit.dataset.go === 'menu' ? '' : '/' + hit.dataset.go);
    else if (hit.dataset.pid) open('/projects/' + encodeURIComponent(hit.dataset.pid));
    else if (act === 'toggleTree') {
      $('tree').classList.toggle('open', hit.classList.toggle('open'));
    } else if (act === 'settings' || act === 'profile') location.href = '/me/settings';
    else if (act === 'help' || act === 'addRoot') openWith(act);
    else if (act === 'logout') {
      void auth
        .logout()
        .catch(() => undefined)
        .finally(() => {
          location.href = '/login.html?out=1';
        });
    }
  });
  side.addEventListener('keydown', (event) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>('.tn');
    if (row && event.key === 'Enter') row.click();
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
    if (view !== undefined && Date.now() - g < 900) open(view);
    g = 0;
  });
  try {
    await loadProjects();
  } catch {
    /* the sidebar works without the project list */
  }
}
