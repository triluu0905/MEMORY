import { showDate } from '../ui/date';
import { btnClass } from '../ui/button';
import { ApiError, json, request } from '../lib/api';
import {
  canEdit,
  chainOf,
  flatten,
  isMine,
  grantDialogHtml,
  manages,
  noteHtml,
  readOnlyBannerHtml,
  visibleIds,
  workspacePageHtml,
  type Filter,
  type Member,
  type Model,
  type Node,
  type Note,
} from './project-access-pure';

// D-27 step 6: the browser side of per-project edit rights. The server is the authority (403 on a blocked save); this
// module only decides what to show. When nothing has loaded yet, every project shows as editable so a slow or failed
// request never hides a person's own work.
export interface Host {
  projects(): unknown[];
  workspaceId(): string | null;
  wsRole(): 'owner' | 'editor' | 'viewer';
  me(): string;
  go(view: string, id?: string | null): void;
  toast(message: string): void;
  openDlg(html: string): void;
  closeDlg(): void;
  rerender(): void;
  locale(): string;
  people(): Promise<{ people: { id: string; name: string; viewOnly?: boolean }[] }>;
}

let host: Host | null = null;
let model: Model | null = null;
let notes: Note[] = [];
let unread = 0;
let solo = false;
let decidable = new Set<string>();
const filter: Filter = { q: '', owner: '', status: '', mine: false };
let grantFor: string | null = null;

const nodes = (): Node[] => flatten(host?.projects());
const ws = (path: string) =>
  `${path}${path.includes('?') ? '&' : '?'}workspace=${encodeURIComponent(host?.workspaceId() ?? '')}`;
const call = <T>(path: string, init?: RequestInit) => request<T>(ws(path), init);
const say = (error: unknown) =>
  host?.toast(error instanceof ApiError ? error.message : 'Không thực hiện được. Thử lại sau.');

export async function loadAccess(): Promise<void> {
  if (!host?.workspaceId()) return;
  try {
    const [access, follows, requests, people] = await Promise.all([
      call<{ members: Member[]; canManage: boolean }>('/projects/access'),
      call<{ projectIds: string[] }>('/project-follows'),
      call<{
        requests: { id: string; projectId: string; requesterId: string; canDecide: boolean }[];
      }>('/project-access-requests'),
      host
        .people()
        .then((result) => result.people.length < 2)
        .catch(() => false),
    ]);
    solo = people;
    const me = host.me();
    model = {
      me,
      wsRole: host.wsRole(),
      privileged: access.canManage,
      members: access.members,
      follows: follows.projectIds,
      requested: requests.requests.filter((r) => r.requesterId === me).map((r) => r.projectId),
    };
    decidable = new Set(requests.requests.filter((r) => r.canDecide).map((r) => r.id));
  } catch {
    model = null;
  }
  await loadNotes();
  host.rerender();
}

async function loadNotes(): Promise<void> {
  try {
    const result = await request<{ items: Note[]; unread: number }>('/notifications');
    const here = host?.workspaceId();
    notes = result.items.filter((n) => !n.payload?.workspaceId || n.payload.workspaceId === here);
    unread = notes.filter((n) => !n.read_at).length;
  } catch {
    notes = [];
    unread = 0;
  }
}

// ---- reads used by workspace/entry.ts
export const ready = () => model !== null;
// Projects created in this session have no owner row until the server has saved them; they are the creator's own.
const fresh = new Set<string>();
export const paAdopt = (id: string) => {
  fresh.add(id);
};
export const paCanEdit = (id: string) => !model || fresh.has(id) || canEdit(model, nodes(), id);
export const paManages = (id: string) => Boolean(model) && manages(model!, nodes(), id);
/** May this person edit purpose and tasks: project owner (or of an ancestor), admin, or creator of a project made this session. Server stays the authority. */
export const paOwns = (id: string) => !model || fresh.has(id) || manages(model, nodes(), id);
/** People who can edit the project (owner or editor on it or an ancestor): the pick list for task assignees. */
export const paEditors = (id: string): { id: string; name: string }[] => {
  if (!model) return [];
  const chain = chainOf(nodes(), id),
    seen = new Map<string, string>();
  for (const row of model.members)
    if (
      chain.includes(row.projectId) &&
      (row.role === 'owner' || row.role === 'editor') &&
      !seen.has(row.userId)
    )
      seen.set(row.userId, row.name);
  return [...seen].map(([uid, name]) => ({ id: uid, name }));
};
/** Owners and editors of the project, its parents included, owners first. An admin without a row is not listed (Q1). */
export const paMembers = (id: string): { name: string; role: 'owner' | 'editor' }[] => {
  if (!model) return [];
  const chain = chainOf(nodes(), id),
    seen = new Map<string, { name: string; role: 'owner' | 'editor' }>();
  for (const row of model.members)
    if (
      chain.includes(row.projectId) &&
      (row.role === 'owner' || row.role === 'editor') &&
      seen.get(row.userId)?.role !== 'owner'
    )
      seen.set(row.userId, { name: row.name, role: row.role });
  return [...seen.values()].sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'));
};
export const paMine = (id: string) => !model || fresh.has(id) || isMine(model, nodes(), id);
export const paVisible = (id: string) =>
  !model || fresh.has(id) || visibleIds(model, nodes()).has(id);
export const paWorkspaceHtml = () =>
  model
    ? workspacePageHtml(model, nodes(), filter)
    : '<div class="view"><div class="empty"><h3>Đang tải workspace…</h3></div></div>';
export const paBanner = (id: string) => (model ? readOnlyBannerHtml(model, nodes(), id) : '');
export const paManageButton = (id: string) =>
  paManages(id)
    ? `<button ${btnClass(['sm'])} data-pa="grant" data-id="${id.replace(/[^\w-]/g, '')}">Quyền sửa</button>`
    : '';
export const paUnread = () => unread;
/** True when the workspace has only the current user, so the shared project directory has nothing to show. */
export const paSolo = () => solo;
export function paNotesHtml(): string {
  return notes
    .map((n) =>
      noteHtml(
        n,
        showDate,
        n.kind === 'access_request' && decidable.has(String(n.payload.requestId)),
      ),
    )
    .join('');
}
/** The bell was opened: everything shown counts as seen. */
export async function paBellOpened(): Promise<void> {
  if (!unread) return;
  unread = 0;
  try {
    await request('/notifications/read', json('POST', { all: true }));
  } catch {
    /* shown again next time */
  }
}

// ---- grant dialog
async function openGrant(id: string): Promise<void> {
  grantFor = id;
  try {
    const [access, people] = await Promise.all([
      call<{ members: Member[] }>(`/projects/access?project=${encodeURIComponent(id)}`),
      host!.people(),
    ]);
    const name = nodes().find((n) => n.id === id)?.name ?? '';
    const canInvite = host!.wsRole() === 'owner' || Boolean(model?.privileged);
    host!.openDlg(grantDialogHtml(name, id, access.members, people.people, canInvite));
  } catch (error) {
    say(error);
  }
}
async function setRole(userId: string, role: string): Promise<void> {
  const id = grantFor;
  if (!id) return;
  try {
    await call('/project-members', json('PUT', { projectId: id, userId, role }));
    await loadAccess();
    await openGrant(id);
  } catch (error) {
    const text =
      error instanceof ApiError
        ? /needs an owner/.test(error.message)
          ? 'Dự án phải còn ít nhất một chủ. Nâng người khác lên chủ trước.'
          : error.message
        : 'Không thực hiện được.';
    await openGrant(id);
    const box = document.getElementById('paErr');
    if (box) box.textContent = text;
  }
}

async function onClick(event: Event): Promise<void> {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-pa]');
  if (!button || !host || button.hasAttribute('disabled')) return;
  const id = button.dataset.id ?? '';
  switch (button.dataset.pa) {
    case 'open':
      host.go('project', id);
      break;
    case 'grant':
      await openGrant(id);
      break;
    case 'follow': {
      const on = !model?.follows.includes(id);
      try {
        await call('/project-follows', json('PUT', { projectId: id, follow: on }));
        if (model)
          model.follows = on ? [...model.follows, id] : model.follows.filter((x) => x !== id);
        host.rerender();
      } catch (error) {
        say(error);
      }
      break;
    }
    case 'ask':
      try {
        await call('/project-access-requests', json('POST', { projectId: id }));
        if (model) model.requested = [...model.requested, id];
        host.toast('Đã gửi yêu cầu cho chủ dự án');
        host.rerender();
      } catch (error) {
        say(error);
      }
      break;
    case 'approve':
    case 'reject':
      try {
        await call(
          `/project-access-requests/${encodeURIComponent(button.dataset.req ?? '')}`,
          json('PUT', { decision: button.dataset.pa }),
        );
        host.toast(button.dataset.pa === 'approve' ? 'Đã cho phép sửa' : 'Đã từ chối');
        await loadAccess();
      } catch (error) {
        say(error);
        await loadAccess();
      }
      break;
    case 'members':
      // The sidebar link already knows the right page: inside the shell for a personal lab, the business page otherwise.
      host.closeDlg();
      document.getElementById('membersLink')?.click();
      break;
    case 'addeditor': {
      const who = document.getElementById('paWho') as HTMLSelectElement | null;
      if (who?.value) await setRole(who.value, 'editor');
      break;
    }
  }
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (target.dataset?.paRole) {
    void setRole(target.dataset.paRole, target.value);
    return;
  }
  if (target.id === 'paOwner') filter.owner = target.value;
  else if (target.id === 'paStatus') filter.status = target.value;
  else if (target.id === 'paMine') filter.mine = target.checked;
  else return;
  host?.rerender();
}
function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (target.id !== 'paQ') return;
  filter.q = target.value;
  const caret = target.selectionStart;
  host?.rerender();
  const next = document.getElementById('paQ') as HTMLInputElement | null;
  if (next) {
    next.focus();
    if (caret != null) next.setSelectionRange(caret, caret);
  }
}

export function installProjectAccess(h: Host): void {
  host = h;
  document.addEventListener('click', (event) => {
    void onClick(event);
  });
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);
  void loadAccess();
}
