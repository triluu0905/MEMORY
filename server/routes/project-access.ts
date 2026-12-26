import { jsonBody, send } from '../http.js';
import { flattenProjects } from '../project-tree.js';
import { stripAssignee } from '../strip-assignee.js';
import { route, UUID, type AccountCtx, type Route } from './route.js';

// D-27 grants, access requests and follows. Every handler resolves the workspace with forRequest, so an account outside
// the business gets the same answer for any id (P25). Ownership is the only thing that lets someone grant or decide (T4).
const PROJECT_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const WINDOW_MS = 60_000, MAX_CHANGES = 60, MAX_REQUESTS_PER_HOUR = 10, MAX_PENDING = 20;
const changes = new Map<string, number[]>();
/** At most MAX_CHANGES grants or decisions per person per minute. */
function tooMany(userId: string): boolean {
  const now = Date.now(), recent = (changes.get(userId) ?? []).filter(time => now - time < WINDOW_MS);
  recent.push(now); changes.set(userId, recent);
  return recent.length > MAX_CHANGES;
}

type Scene = { ownerId: string; privileged: boolean; role: string; chainOf: (id: string) => string[] | null; nameOf: (id: string) => string; manages: (id: string) => boolean };
/** The workspace, its projects from the blob, and what this caller may manage. Null when the caller is not a member. */
async function scene({ url, deps, account }: AccountCtx): Promise<Scene | null> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return null;
  const row = await deps.repos.workspaces.accessRow(access.ownerId, account.id);
  if (!row) return null;
  const privileged = row.kind === 'personal' ? row.workspace_role === 'owner' : row.org_role === 'admin';
  const saved = await deps.repos.workspaces.load(access.ownerId);
  const flat = new Map(flattenProjects((saved?.data as { projects?: unknown } | null)?.projects).map(project => [project.id, project]));
  const roles = await deps.repos.workspaces.projectRoles(access.ownerId, account.id);
  const chainOf = (id: string): string[] | null => {
    if (!flat.has(id)) return null;
    const out: string[] = [];
    for (let at: string | null = id; at && flat.has(at) && !out.includes(at); at = flat.get(at)!.parentId) out.push(at);
    return out;
  };
  return {
    ownerId: access.ownerId, privileged, role: access.role, chainOf,
    nameOf: id => String(flat.get(id)?.own.name ?? id),
    manages: id => privileged || (chainOf(id) ?? []).some(ancestor => roles.get(ancestor) === 'owner')
  };
}
const notFound = (res: AccountCtx['res']) => send(res, 404, { error: 'Not found' });

async function show(ctx: AccountCtx): Promise<void> {
  const s = await scene(ctx);
  if (!s) return send(ctx.res, 403, { error: 'Workspace access denied' });
  const project = ctx.url.searchParams.get('project');
  let ids: string[] | null = null;
  if (project) { ids = PROJECT_ID.test(project) ? s.chainOf(project) : null; if (!ids) return notFound(ctx.res); }
  const members = await ctx.deps.repos.projects.members(s.ownerId, ids);
  return send(ctx.res, 200, { members: members.map(row => ({ projectId: row.project_id, userId: row.user_id, name: row.name, role: row.role, inherited: Boolean(project) && row.project_id !== project })), canManage: project ? s.manages(project) : s.privileged });
}

async function setMember(ctx: AccountCtx): Promise<void> {
  const { res, deps, account } = ctx;
  const s = await scene(ctx);
  if (!s) return send(res, 403, { error: 'Workspace access denied' });
  const input = await jsonBody(ctx.req);
  const projectId = String(input.projectId ?? ''), userId = String(input.userId ?? ''), role = input.role;
  if (!PROJECT_ID.test(projectId) || !s.chainOf(projectId)) return notFound(res);
  if (role !== 'owner' && role !== 'editor' && role !== 'none') return send(res, 400, { error: 'Invalid role' });
  if (!new RegExp(`^${UUID}$`, 'i').test(userId)) return send(res, 400, { error: 'Invalid user' });
  if (!s.manages(projectId)) return send(res, 403, { error: 'Only the project owner or an admin can change who may edit it' });
  if (tooMany(account.id)) return send(res, 429, { error: 'Too many changes, wait a minute' });
  const target = await deps.repos.projects.grantee(s.ownerId, userId);
  if (!target) return notFound(res);
  if (target === 'viewer' && role !== 'none') return send(res, 400, { error: 'A viewer cannot be given edit rights' });
  const outcome = await deps.repos.projects.setRole(s.ownerId, projectId, userId, role, account.id);
  if (outcome === 'missing') return notFound(res);
  if (outcome === 'last_owner') return send(res, 400, { error: 'A project needs an owner: give ownership to someone else first' });
  if (role === 'none') {
    // R10: the person leaves the tasks of this project. The grant already holds, so a failed clean-up is reported, not rolled back.
    try { await stripAssignee(deps.repos, s.ownerId, projectId, userId, account); } catch { return send(res, 200, { ok: true, tasksKept: true }); }
  }
  return send(res, 200, { ok: true });
}

/** Nearest owner up the chain, else the stand-in owner. */
async function recipientFor(ctx: AccountCtx, s: Scene, projectId: string): Promise<string | null> {
  const chain = s.chainOf(projectId) ?? [];
  const owners = await ctx.deps.repos.projects.ownersOf(s.ownerId, chain);
  for (const id of chain) { const owner = owners.get(id)?.[0]; if (owner) return owner; }
  return ctx.deps.repos.projects.fallbackOwner(s.ownerId);
}

async function requestAccess(ctx: AccountCtx): Promise<void> {
  const { res, deps, account } = ctx;
  const s = await scene(ctx);
  if (!s) return send(res, 403, { error: 'Workspace access denied' });
  const projectId = String((await jsonBody(ctx.req)).projectId ?? '');
  if (!PROJECT_ID.test(projectId) || !s.chainOf(projectId)) return notFound(res);
  if (s.role === 'viewer') return send(res, 403, { error: 'A viewer cannot ask for edit rights' });
  const roles = await deps.repos.workspaces.projectRoles(s.ownerId, account.id);
  if (s.manages(projectId) || (s.chainOf(projectId) ?? []).some(id => roles.has(id))) return send(res, 409, { error: 'You can already edit this project' });
  if (await deps.repos.projects.requestsInLastHour(s.ownerId, account.id) >= MAX_REQUESTS_PER_HOUR || await deps.repos.projects.pendingCount(s.ownerId, account.id) >= MAX_PENDING) return send(res, 429, { error: 'Too many requests, wait before asking again' });
  const recipient = await recipientFor(ctx, s, projectId);
  if (!recipient || recipient === account.id) return send(res, 409, { error: 'You can already edit this project' });
  const created = await deps.repos.projects.createRequest(s.ownerId, projectId, s.nameOf(projectId), account, recipient);
  if (created === 'missing') return notFound(res);
  if (created === 'duplicate') return send(res, 409, { error: 'You already asked for this project' });
  return send(res, 200, { id: created.id });
}

async function decide(ctx: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const { res, deps, account } = ctx;
  const s = await scene(ctx);
  if (!s) return send(res, 403, { error: 'Workspace access denied' });
  const found = await deps.repos.projects.request(s.ownerId, m[1]!);
  if (!found) return notFound(res);
  const decision = (await jsonBody(ctx.req)).decision;
  if (decision !== 'approve' && decision !== 'reject') return send(res, 400, { error: 'Invalid decision' });
  if (found.requester_id === account.id || !s.manages(found.project_id)) return send(res, 403, { error: 'Only the project owner can decide this request' });
  if (tooMany(account.id)) return send(res, 429, { error: 'Too many changes, wait a minute' });
  if (decision === 'approve' && await deps.repos.projects.grantee(s.ownerId, found.requester_id) !== 'ok') return send(res, 400, { error: 'This person can no longer be given edit rights' });
  const result = await deps.repos.projects.decide(s.ownerId, m[1]!, decision === 'approve', account.id);
  if (result === 'missing') return notFound(res);
  return result === 'gone' ? send(res, 409, { error: 'This request was already decided' }) : send(res, 200, { ok: true });
}

async function listRequests(ctx: AccountCtx): Promise<void> {
  const s = await scene(ctx);
  if (!s) return send(ctx.res, 403, { error: 'Workspace access denied' });
  const all = await ctx.deps.repos.projects.requests(s.ownerId);
  const mine = all.filter(row => row.requester_id === ctx.account.id || s.manages(row.project_id));
  return send(ctx.res, 200, { requests: mine.map(row => ({ id: row.id, projectId: row.project_id, requesterId: row.requester_id, requesterName: row.requester_name, createdAt: row.created_at, canDecide: row.requester_id !== ctx.account.id && s.manages(row.project_id) })) });
}

async function follow(ctx: AccountCtx): Promise<void> {
  const s = await scene(ctx);
  if (!s) return send(ctx.res, 403, { error: 'Workspace access denied' });
  const input = await jsonBody(ctx.req);
  const projectId = String(input.projectId ?? '');
  if (!PROJECT_ID.test(projectId) || !s.chainOf(projectId)) return notFound(ctx.res);
  if (tooMany(ctx.account.id)) return send(ctx.res, 429, { error: 'Too many changes, wait a minute' });
  const followed = await ctx.deps.repos.projects.follow(s.ownerId, projectId, ctx.account.id, input.follow !== false);
  if (followed === 'missing') return notFound(ctx.res);
  return send(ctx.res, 200, { ok: true });
}

async function follows(ctx: AccountCtx): Promise<void> {
  const s = await scene(ctx);
  if (!s) return send(ctx.res, 403, { error: 'Workspace access denied' });
  return send(ctx.res, 200, { projectIds: await ctx.deps.repos.projects.follows(s.ownerId, ctx.account.id) });
}

async function notifications({ res, deps, account }: AccountCtx): Promise<void> {
  return send(res, 200, await deps.repos.projects.notifications(account.id));
}
async function markRead({ req, res, deps, account }: AccountCtx): Promise<void> {
  const input = await jsonBody(req);
  const ids = Array.isArray(input.ids) ? input.ids.map(String).filter(id => new RegExp(`^${UUID}$`, 'i').test(id)).slice(0, 200) : null;
  await deps.repos.projects.markRead(account.id, input.all === true ? null : ids ?? []);
  return send(res, 200, { ok: true });
}
/** Sent by the page on pagehide (sendBeacon): closes only the caller's own open work sessions, early. */
async function closeSession({ res, deps, account }: AccountCtx): Promise<void> {
  await deps.repos.projects.closeBatchesFor(account.id);
  return send(res, 200, { ok: true });
}

export const projectAccessRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/notifications', notifications),
  route('POST', '/api/notifications/read', markRead),
  route('POST', '/api/project-changes/close', closeSession),
  route('GET', '/api/projects/access', show),
  route('PUT', '/api/project-members', setMember),
  route('GET', '/api/project-access-requests', listRequests),
  route('POST', '/api/project-access-requests', requestAccess),
  route('PUT', `/api/project-access-requests/(${UUID})`, decide),
  route('GET', '/api/project-follows', follows),
  route('PUT', '/api/project-follows', follow)
];
