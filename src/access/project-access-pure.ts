import { iconSvg } from '../ui/icon.js';
import { selClass } from '../ui/field.js';
import { btnClass, xClass } from '../ui/button.js';
import { esc } from '../lib/text.js';
import { pageHead } from '../ui/page-head.js';
// D-27 step 6: pure, DOM-free builders for the Workspace page, the grant dialog and the notification list.
// Every piece of user text goes through esc() (P23); no builder concatenates a raw name. This file is compiled for the
// unit tests (tests/project-access-ui.mjs) as well as bundled into the app.

export type Role = 'owner' | 'editor' | 'none';
export interface Member {
  projectId: string;
  userId: string;
  name: string;
  role: Role;
  inherited?: boolean;
}
export interface Node {
  id: string;
  name: string;
  status: string;
  archived: boolean;
  parentId: string | null;
  depth: number;
}
export interface Model {
  me: string;
  wsRole: 'owner' | 'editor' | 'viewer';
  privileged: boolean;
  members: Member[];
  follows: string[];
  requested: string[];
}
export interface Filter {
  q: string;
  owner: string;
  status: string;
  mine: boolean;
}
export interface Note {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
}

/** Flatten the nested project blob into rows in display order, with depth and parent. */
export function flatten(
  projects: unknown,
  parentId: string | null = null,
  depth = 0,
  out: Node[] = [],
): Node[] {
  if (!Array.isArray(projects)) return out;
  for (const raw of projects) {
    const p = raw as {
      id?: unknown;
      name?: unknown;
      status?: unknown;
      archived?: unknown;
      children?: unknown;
    };
    if (typeof p?.id !== 'string') continue;
    out.push({
      id: p.id,
      name: String(p.name ?? ''),
      status: p.status === 'done' ? 'done' : 'running',
      archived: Boolean(p.archived),
      parentId,
      depth,
    });
    flatten(p.children, p.id, depth + 1, out);
  }
  return out;
}

/** The project and its ancestors, nearest first. */
export function chainOf(nodes: Node[], id: string): string[] {
  const by = new Map(nodes.map((node) => [node.id, node]));
  const out: string[] = [];
  for (let at: string | null = id; at && by.has(at) && !out.includes(at); at = by.get(at)!.parentId)
    out.push(at);
  return out;
}

const rowsFor = (model: Model, ids: string[]) =>
  model.members.filter((row) => ids.includes(row.projectId));

/** Owners at the nearest level up the chain that has any: no owner row means data from before the migration. */
export function ownerRows(model: Model, nodes: Node[], id: string): { id: string; name: string }[] {
  for (const at of chainOf(nodes, id)) {
    const rows = model.members.filter(
      (member) => member.projectId === at && member.role === 'owner',
    );
    if (rows.length) return rows.map((row) => ({ id: row.userId, name: row.name }));
  }
  return [];
}
/** Names of the owners, comma separated, or '' when none. */
export const ownerName = (model: Model, nodes: Node[], id: string): string =>
  ownerRows(model, nodes, id)
    .map((row) => row.name)
    .join(', ');
export const ownerIds = (model: Model, nodes: Node[], id: string): string[] =>
  ownerRows(model, nodes, id).map((row) => row.id);

/** What this person may do with the project. Mirrors the server rule; the server stays the authority. */
export function canEdit(model: Model, nodes: Node[], id: string): boolean {
  if (model.wsRole === 'viewer') return false;
  if (model.privileged) return true;
  return rowsFor(model, chainOf(nodes, id)).some(
    (row) => row.userId === model.me && (row.role === 'owner' || row.role === 'editor'),
  );
}

/** May this person hand out edit rights on the project: workspace owner or admin, or owner of it or an ancestor. */
export function manages(model: Model, nodes: Node[], id: string): boolean {
  if (model.wsRole === 'viewer') return false;
  return (
    model.privileged ||
    rowsFor(model, chainOf(nodes, id)).some(
      (row) => row.userId === model.me && row.role === 'owner',
    )
  );
}

/** My projects: a direct owner or editor row on the project or an ancestor. Admins are not "mine" for every project. */
export function isMine(model: Model, nodes: Node[], id: string): boolean {
  return rowsFor(model, chainOf(nodes, id)).some(
    (row) => row.userId === model.me && (row.role === 'owner' || row.role === 'editor'),
  );
}

export type Relation = 'owner' | 'editor' | 'admin' | 'follow' | 'view';
export function relation(model: Model, nodes: Node[], id: string): Relation {
  const mine = rowsFor(model, chainOf(nodes, id)).filter((row) => row.userId === model.me);
  if (mine.some((row) => row.role === 'owner')) return 'owner';
  if (mine.some((row) => row.role === 'editor')) return 'editor';
  if (canEdit(model, nodes, id)) return 'admin';
  return model.follows.includes(id) ? 'follow' : 'view';
}
const RELATION_LABEL: Record<Relation, string> = {
  owner: 'Chủ dự án',
  editor: 'Được sửa',
  admin: 'Quản trị',
  follow: 'Đang theo dõi',
  view: 'Chỉ xem',
};
export const relationLabel = (value: Relation) => RELATION_LABEL[value];

/** Sidebar: show my projects, followed projects and the ancestors that hold them, so nesting stays readable. */
export function visibleIds(model: Model, nodes: Node[]): Set<string> {
  const show = new Set<string>();
  for (const node of nodes) {
    if (!isMine(model, nodes, node.id) && !model.follows.includes(node.id)) continue;
    for (const at of chainOf(nodes, node.id)) show.add(at);
  }
  return show;
}

export function filterNodes(model: Model, nodes: Node[], filter: Filter): Node[] {
  const q = filter.q.trim().toLowerCase();
  return nodes.filter((node) => {
    if (node.archived) return false;
    if (filter.status && node.status !== filter.status) return false;
    if (filter.owner && !ownerIds(model, nodes, node.id).includes(filter.owner)) return false;
    if (filter.mine && !isMine(model, nodes, node.id)) return false;
    if (
      q &&
      !node.name.toLowerCase().includes(q) &&
      !ownerName(model, nodes, node.id).toLowerCase().includes(q)
    )
      return false;
    return true;
  });
}

export function ownersOf(model: Model, nodes: Node[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const node of nodes)
    for (const owner of ownerRows(model, nodes, node.id))
      if (!seen.has(owner.id)) seen.set(owner.id, owner.name);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The Workspace page: every project in the workspace, readable by everyone, with search and filters. */
export function workspacePageHtml(model: Model, nodes: Node[], filter: Filter): string {
  const rows = filterNodes(model, nodes, filter);
  const owners = ownersOf(model, nodes);
  const row = (node: Node) => {
    const rel = relation(model, nodes, node.id),
      edit = canEdit(model, nodes, node.id);
    const followed = model.follows.includes(node.id),
      asked = model.requested.includes(node.id);
    const owner = ownerName(model, nodes, node.id);
    return (
      `<div class="pa-row" data-pa-row="${esc(node.id)}" style="--d:${Math.min(node.depth, 4)}">` +
      `<div class="pa-main"><b class="pa-name">${esc(node.name || 'Không tên')}</b>` +
      `<small class="pa-sub">${owner ? esc(owner) : 'Chưa có chủ'} · ${node.status === 'done' ? 'Hoàn thành' : 'Đang thực hiện'}</small></div>` +
      `<span class="pa-rel pa-${rel}">${relationLabel(rel)}</span>` +
      `<div class="pa-acts"><button ${btnClass(['sm'])} data-pa="open" data-id="${esc(node.id)}">Mở</button>` +
      (edit
        ? ''
        : `<button ${btnClass(['sm'])} data-pa="follow" data-id="${esc(node.id)}" aria-pressed="${followed}">${followed ? 'Bỏ theo dõi' : 'Theo dõi'}</button>`) +
      (!edit && model.wsRole !== 'viewer'
        ? `<button ${btnClass(['sm'])} data-pa="ask" data-id="${esc(node.id)}"${asked ? ' disabled' : ''}>${asked ? 'Đã xin' : 'Xin quyền sửa'}</button>`
        : '') +
      '</div></div>'
    );
  };
  return (
    `<div class="view">` +
    pageHead(
      'Workspace',
      'Mọi người trong workspace đều xem được mọi dự án. Chỉ chủ dự án và người được cấp quyền mới sửa được.',
    ) +
    `<div class="card pa-bar"><input class="pa-q" id="paQ" type="search" value="${esc(filter.q)}" placeholder="Tìm dự án hoặc chủ dự án" aria-label="Tìm dự án" autocomplete="off">` +
    `<select ${selClass()} id="paOwner" data-menu="1" aria-label="Lọc theo chủ"><option value="">Mọi chủ dự án</option>${owners.map((o) => `<option value="${esc(o.id)}"${o.id === filter.owner ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select>` +
    `<select ${selClass()} id="paStatus" data-menu="1" aria-label="Lọc theo trạng thái"><option value="">Mọi trạng thái</option><option value="running"${filter.status === 'running' ? ' selected' : ''}>Đang thực hiện</option><option value="done"${filter.status === 'done' ? ' selected' : ''}>Hoàn thành</option></select>` +
    `<label class="pa-chk"><input type="checkbox" id="paMine"${filter.mine ? ' checked' : ''}> Chỉ dự án của tôi</label></div>` +
    `<div class="card pa-list">${rows.length ? rows.map(row).join('') : '<div class="empty"><div class="ei"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/></svg></div><h3>Không có dự án nào khớp</h3><p>Thử bỏ bớt bộ lọc.</p></div>'}</div></div>`
  );
}

/** Banner for a project the viewer cannot edit. */
export function readOnlyBannerHtml(model: Model, nodes: Node[], id: string): string {
  if (canEdit(model, nodes, id)) return '';
  const owner = ownerName(model, nodes, id),
    followed = model.follows.includes(id),
    asked = model.requested.includes(id);
  return (
    `<div class="pa-banner" role="status"><span>${owner ? 'Bạn đang xem dự án của <b>' + esc(owner) + '</b> ở chế độ chỉ xem.' : 'Bạn đang xem dự án ở chế độ chỉ xem.'}</span><span class="pa-acts">` +
    `<button ${btnClass(['sm'])} data-pa="follow" data-id="${esc(id)}" aria-pressed="${followed}">${followed ? 'Bỏ theo dõi' : 'Theo dõi'}</button>` +
    (model.wsRole !== 'viewer'
      ? `<button ${btnClass(['sm', 'pri'])} data-pa="ask" data-id="${esc(id)}"${asked ? ' disabled' : ''}>${asked ? 'Đã xin quyền' : 'Xin quyền sửa'}</button>`
      : '') +
    '</span></div>'
  );
}

const ROLE_LABEL: Record<Role, string> = {
  owner: 'Chủ dự án',
  editor: 'Được sửa',
  none: 'Không có quyền',
};
/** The grant dialog. Inherited rows come from a parent project and are shown, not editable, here. */
export function grantDialogHtml(
  projectName: string,
  projectId: string,
  members: Member[],
  people: { id: string; name: string; viewOnly?: boolean }[],
  canInvite = false,
): string {
  const direct = members.filter((member) => !member.inherited),
    inherited = members.filter((member) => member.inherited);
  const have = new Set(members.map((member) => member.userId));
  const candidates = people.filter((person) => !have.has(person.id) && !person.viewOnly);
  const why =
    people.length < 2
      ? 'Chưa có ai khác trong lab.'
      : 'Người chỉ được xem không có trong danh sách.';
  const invite = canInvite
    ? '<button type="button" class="pa-link" data-pa="members">Mời người ở trang Thành viên</button>'
    : '<span>Nhờ chủ lab mời thêm người.</span>';
  const roleSelect = (userId: string, role: Role) =>
    `<select ${selClass()} data-menu="1" data-pa-role="${esc(userId)}" aria-label="Quyền"><option value="owner"${role === 'owner' ? ' selected' : ''}>${ROLE_LABEL.owner}</option><option value="editor"${role === 'editor' ? ' selected' : ''}>${ROLE_LABEL.editor}</option><option value="none">Thu hồi</option></select>`;
  return (
    `<div class="dh"><div><span class="tagm">Quyền sửa</span><h3>${esc(projectName)}</h3></div><button ${xClass()} data-act="close" aria-label="Đóng">${iconSvg('x')}</button></div><div class="db pa-grant" data-pid="${esc(projectId)}">` +
    `<p class="pa-hint">Mọi người trong workspace luôn xem được. Chỉ người ở đây mới sửa được. Quyền áp xuống cả dự án con. Dự án có thể có nhiều chủ; chủ cuối cùng không hạ hoặc thu quyền được. Thu quyền sửa thì người đó cũng bị gỡ khỏi task của dự án.</p>` +
    `<div class="pa-members">${direct.map((member) => `<div class="pa-mrow"><span class="pa-name">${esc(member.name)}</span>${roleSelect(member.userId, member.role)}</div>`).join('') || '<div class="pa-hint">Chưa có ai.</div>'}` +
    inherited
      .map(
        (member) =>
          `<div class="pa-mrow pa-inh"><span class="pa-name">${esc(member.name)}</span><small>${ROLE_LABEL[member.role]} (từ dự án cha)</small></div>`,
      )
      .join('') +
    '</div>' +
    (candidates.length
      ? `<div class="pa-add"><select data-menu="1" ${selClass()} id="paWho" aria-label="Thêm người">${candidates.map((person) => `<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('')}</select><button ${btnClass(['sm', 'pri'])} data-pa="addeditor">Cho phép sửa</button></div>`
      : '') +
    `<p class="pa-hint pa-invite">${why}<br>${invite}</p>` +
    '<div class="pa-err" id="paErr" role="alert"></div></div><div class="df"><button ' +
    btnClass(['pri']) +
    ' data-act="close">Xong</button></div>'
  );
}

const PART_LABEL: Record<string, string> = {
  samples: 'mẫu',
  processes: 'quy trình',
  flowchart: 'flowchart',
  files: 'tệp',
  details: 'thông tin dự án',
};
/** One bell entry. `fmt` formats ISO times for the viewer's locale. */
export function noteHtml(
  note: Note,
  fmt: (iso: string) => string = (iso) => iso,
  canDecide = false,
): string {
  const p = note.payload ?? {};
  const unread = note.read_at ? '' : ' pa-unread';
  if (note.kind === 'access_request') {
    return (
      `<div class="pa-note${unread}" data-note="${esc(note.id)}"><span><b>${esc(p.requesterName)}</b> xin quyền sửa <b>${esc(p.projectName)}</b><br><small>${esc(fmt(note.created_at))}</small></span>` +
      (canDecide
        ? `<span class="pa-acts"><button ${btnClass(['sm', 'pri'])} data-pa="approve" data-req="${esc(p.requestId)}">Duyệt</button><button ${btnClass(['sm'])} data-pa="reject" data-req="${esc(p.requestId)}">Từ chối</button></span>`
        : '') +
      '</div>'
    );
  }
  if (note.kind === 'project_changes_batch') {
    const parts = (Array.isArray(p.parts) ? p.parts : [])
      .map((part) => PART_LABEL[String(part)] ?? String(part))
      .join(', ');
    return `<button type="button" class="pa-note${unread}" data-note="${esc(note.id)}" data-goP="${esc(p.projectId)}"><span><b>${esc(p.actorName)}</b> đã sửa <b>${esc(p.projectName)}</b><br><small>${esc(p.saves)} lần lưu${parts ? ' · <span>' + esc(parts) + '</span>' : ''} · ${esc(fmt(String(p.to ?? note.created_at)))}</small></span></button>`;
  }
  return '';
}
