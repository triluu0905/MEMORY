import { jsonBody, send } from '../http.js';
import { validateWorkspace } from '../workspace-validate.js';
import { route, type AccountCtx, type Route } from './route.js';

async function list({ res, deps, account }: AccountCtx): Promise<void> {
  const [workspaces, businessWorkspaces] = await Promise.all([deps.repos.workspaces.listPersonal(account.id), deps.repos.workspaces.listBusiness(account.id)]);
  return send(res, 200, { workspaces, businessWorkspaces });
}

async function get({ res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const saved = await deps.repos.workspaces.load(access.ownerId);
  return send(res, 200, { data: saved?.data ?? null, revision: saved?.revision ?? '0', workspaceId: access.ownerId, role: access.role });
}

async function sampleHistory({ res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const sampleId = url.searchParams.get('sample') || '';
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(sampleId)) return send(res, 400, { error: 'Invalid sample' });
  return send(res, 200, { history: await deps.repos.workspaces.sampleHistory(access.ownerId, sampleId) });
}

async function put({ req, res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url, true);
  if (!access) return send(res, 403, { error: 'You do not have permission to edit this workspace' });
  const input = await jsonBody(req);
  const data = input.data as { projects?: unknown; charts?: unknown } | null;
  if (!data || !Array.isArray(data.projects) || !Array.isArray(data.charts)) return send(res, 400, { error: 'Invalid workspace' });
  if (!validateWorkspace(data).ok) return send(res, 400, { error: 'Invalid workspace' });
  const revision = Number(input.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) return send(res, 400, { error: 'Invalid revision' });
  const saved = await deps.repos.workspaces.save(access.ownerId, revision, input.data, account);
  if (saved.conflict) return send(res, 409, { error: 'Workspace changed elsewhere' });
  return send(res, 200, { revision: saved.revision });
}

export const workspaceRoutes: Route<AccountCtx>[] = [
  route('GET', '/api/workspaces', list),
  route('GET', '/api/workspace', get),
  route('GET', '/api/sample-history', sampleHistory),
  route('PUT', '/api/workspace', put)
];
