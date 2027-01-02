import { jsonBody, send } from '../http.js';
import { addedAssignees } from '../assignee-check.js';
import { checkProjectWrite } from '../project-access.js';
import { heldHashes, mergeWorkspace, sameHashes, workspaceHashes, type Hashes } from '../project-merge.js';
import { workspaceProblems } from '../project-rows.js';
import { sidebarTree } from '../sidebar-projects.js';
import { validateWorkspace } from '../workspace-validate.js';
import { route, type AccountCtx, type Route } from './route.js';

async function list({ res, deps, account }: AccountCtx): Promise<void> {
  const [workspaces, businessWorkspaces] = await Promise.all([deps.repos.workspaces.listPersonal(account.id), deps.repos.workspaces.listBusiness(account.id)]);
  return send(res, 200, { workspaces, businessWorkspaces });
}

/** Project names of every place the account belongs to, for the sidebar. */
async function sidebar({ res, deps, account }: AccountCtx): Promise<void> {
  await deps.repos.workspaces.ensurePersonal(account.id);
  const [personal, business] = await Promise.all([deps.repos.workspaces.listPersonal(account.id), deps.repos.workspaces.listBusiness(account.id)]);
  const places = [
    ...(personal as { id: string; name: string }[]).map((w) => ({ id: w.id, kind: w.id === account.id ? 'me' : 'shared', name: w.name })),
    ...(business as { id: string; name: string; slug: string | null; org_slug: string; org_name: string }[]).map((w) => ({ id: w.id, kind: 'lab', name: w.name, slug: w.slug, org_slug: w.org_slug, org_name: w.org_name }))
  ];
  const { rows, mine, followed } = await deps.repos.workspaces.sidebarRows(places.map((p) => p.id), account.id);
  const rights = await Promise.all(places.map(async (place) => {
    const row = await deps.repos.workspaces.accessRow(place.id, account.id);
    return { viewer: !row || row.workspace_role === 'viewer' && row.org_role !== 'admin', privileged: row?.kind === 'personal' ? row.workspace_role === 'owner' : row?.org_role === 'admin' };
  }));
  return send(res, 200, {
    places: places.map((place, i) => ({ ...place, projects: sidebarTree(rows.filter((r) => r.workspaceId === place.id), mine.get(place.id) ?? new Set(), followed.get(place.id) ?? new Set(), rights[i]!) }))
  });
}

async function get({ res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const [saved, row] = await Promise.all([deps.repos.workspaces.load(access.ownerId), deps.repos.workspaces.accessRow(access.ownerId, account.id)]);
  // A personal workspace has no lab, so the screen keeps its default format.
  return send(res, 200, { dateFormat: row?.date_format ?? null, data: saved?.data ?? null, revision: saved?.revision ?? '0', workspaceId: access.ownerId, role: access.role, hashes: workspaceHashes(saved?.data ?? null), serverNow: Date.now() });
}

async function sampleHistory({ res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const sampleId = url.searchParams.get('sample') || '';
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(sampleId)) return send(res, 400, { error: 'Invalid sample' });
  return send(res, 200, { history: await deps.repos.workspaces.sampleHistory(access.ownerId, sampleId) });
}

type AssignRow = { kind: string; workspace_role: string | null; org_role: string | null };
/** Only the workspace owner (personal) or a business admin may assign step owners. */
function mayAssign(row: AssignRow): boolean {
  return row.kind === 'personal' ? row.workspace_role === 'owner' : row.org_role === 'admin';
}

/** Step owners are picked from these people. Only the workspace owner (personal) or a business admin may assign. */
async function people({ res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const row = await deps.repos.workspaces.accessRow(access.ownerId, account.id);
  if (!row) return send(res, 403, { error: 'Workspace access denied' });
  const canAssign = mayAssign(row);
  const list = await deps.repos.workspaces.people(access.ownerId, row.organization_id);
  return send(res, 200, { people: list, canAssign, me: account.id });
}

/** Returns a reason when a newly given assignee cannot edit the step's project, otherwise null. */
async function assigneeProblem(deps: AccountCtx['deps'], workspaceId: string, actorId: string, before: unknown, after: unknown, created: Set<string>): Promise<string | null> {
  const added = addedAssignees(before, after);
  const verdicts = new Map<string, Promise<{ privileged: boolean; roles: Map<string, string> } | null>>();
  const load = (userId: string) => {
    if (!verdicts.has(userId)) verdicts.set(userId, (async () => {
      const row = await deps.repos.workspaces.accessRow(workspaceId, userId);
      return row ? { privileged: mayAssign(row), roles: await deps.repos.workspaces.projectRoles(workspaceId, userId) } : null;
    })());
    return verdicts.get(userId)!;
  };
  for (const item of added) {
    if (item.userId === actorId && created.has(item.projectId)) continue;
    const who = await load(item.userId);
    if (!who) return 'Assignee is not in this workspace';
    if (who.privileged || item.chain.some(id => who.roles.get(id) === 'owner' || who.roles.get(id) === 'editor')) continue;
    return 'Assignee cannot edit this project';
  }
  return null;
}

async function put({ req, res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url, true);
  if (!access) return send(res, 403, { error: 'You do not have permission to edit this workspace' });
  const input = await jsonBody(req);
  const data = input.data as { projects?: unknown; charts?: unknown } | null;
  if (!data || !Array.isArray(data.projects) || !Array.isArray(data.charts)) return send(res, 400, { error: 'Invalid workspace' });
  // Without its own id a project or chart has no row to live in, so it would vanish without a trace.
  if (!validateWorkspace(data).ok || workspaceProblems(data).length) return send(res, 400, { error: 'Invalid workspace' });
  const revision = Number(input.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) return send(res, 400, { error: 'Invalid revision' });
  const row = await deps.repos.workspaces.accessRow(access.ownerId, account.id);
  if (!row) return send(res, 403, { error: 'Workspace access denied' });
  const baseHashes = input.baseHashes && typeof input.baseHashes === 'object' && !Array.isArray(input.baseHashes) ? input.baseHashes as Hashes : null;
  const privileged = mayAssign(row);
  const roles = await deps.repos.workspaces.projectRoles(access.ownerId, account.id);
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await deps.repos.workspaces.load(access.ownerId);
    const currentRevision = Number(current?.revision ?? 0);
    let next: unknown = input.data, stale: string[] = [];
    // D-69: an equal revision does not prove the client holds the current content. After a merge the client gets the new
    // revision but still holds old copies, so the base hashes decide too.
    if (currentRevision !== revision || (baseHashes && !sameHashes(baseHashes, workspaceHashes(current?.data ?? null)))) {
      // P34: a client without base hashes cannot be merged, so the old revision rule applies.
      if (!baseHashes) return send(res, 409, { error: 'Workspace changed elsewhere' });
      const merged = mergeWorkspace(current?.data ?? { projects: [], charts: [] }, input.data, baseHashes);
      if (!merged.ok) return send(res, 409, { error: 'Workspace changed elsewhere', conflicts: merged.conflicts });
      if (!validateWorkspace(merged.data).ok || workspaceProblems(merged.data).length) return send(res, 409, { error: 'Workspace changed elsewhere' });
      next = merged.data; stale = merged.stale;
    }
    // D-27: only the project owner, granted editors and the workspace owner or business admin may change a project.
    const verdict = checkProjectWrite(current?.data ?? null, next, { privileged, roles });
    if (!verdict.ok) return send(res, verdict.status, { error: verdict.status === 403 ? 'You do not have permission to edit this project' : verdict.reason });
    // project-tasks R2: every newly named assignee must be able to edit that project (owner or editor on it or an ancestor, or workspace owner or admin).
    const problem = await assigneeProblem(deps, access.ownerId, account.id, current?.data ?? null, next, new Set(verdict.sync.created));
    if (problem) return send(res, 400, { error: problem });
    const saved = await deps.repos.workspaces.save(access.ownerId, currentRevision, next, account, verdict.sync);
    if (saved.conflict) continue;
    await deps.repos.projects.recordChanges(access.ownerId, account.id, current?.data ?? null, next, verdict.sync.upsert.map(item => item.id));
    return send(res, 200, { revision: saved.revision, hashes: baseHashes ? heldHashes(input.data, baseHashes, next) : workspaceHashes(next), stale });
  }
  return send(res, 409, { error: 'Workspace changed elsewhere' });
}

export const workspaceRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/workspaces', list),
  route('GET', '/api/sidebar-projects', sidebar),
  route('GET', '/api/workspace', get),
  route('GET', '/api/sample-history', sampleHistory),
  route('GET', '/api/workspace-people', people),
  route('PUT', '/api/workspace', put)
];
