// Chemical master data endpoints (specs/chemical-master/TECH.md).
//   GET /api/chemicals?workspace=<id>      picker list: shared rows plus the lab's rows (personal workspace: shared only)
//   GET|POST /api/orgs/<slug>/chemicals    the lab's own list, mounted from business.ts after it checked the role and the lab status
//   PATCH /api/orgs/<slug>/chemicals/<id>  edit or hide one of the lab's rows
// Shared rows have no write route. A row of another lab or a shared row answers 404, never 403, so its existence stays hidden.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { jsonBody, send } from '../http.js';
import { UUID_RE } from '../patterns.js';
import { parseChemicalPatch, parseNewChemical } from '../chemical-input.js';
import type { ChemicalRepository, ChemicalRow } from '../repositories/chemicals.js';
import { route, type AccountCtx, type Route } from './route.js';

const present = (row: ChemicalRow) => ({ id: row.id, scope: row.organization_id ? 'lab' : 'shared', formula: row.formula, name_en: row.name_en, cas: row.cas, synonyms: row.synonyms, hidden: row.hidden });

async function forWorkspace({ res, url, deps, account }: AccountCtx): Promise<void> {
  const workspaceId = url.searchParams.get('workspace') || account.id;
  const access = await deps.access.accessFor(account, workspaceId);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  return send(res, 200, { chemicals: (await deps.repos.chemicals.forWorkspace(access.organizationId)).map(present) });
}

export const chemicalRoutes: Route<AccountCtx>[] = [route('GET', '/api/chemicals', forWorkspace)];

export type LabChemicalContext = {
  chemicals: ChemicalRepository;
  org: { id: string };
  account: { id: string };
  isAdmin: boolean;
  rest: string;
  method: string;
  req: IncomingMessage;
  res: ServerResponse;
  jsonBody: typeof jsonBody;
  send: typeof send;
};

/** Called by business.ts for `/chemicals` and `/chemicals/<id>`. A suspended lab was already refused for writes there. */
export async function handleLabChemicals(ctx: LabChemicalContext): Promise<void> {
  const { chemicals, org, account, isAdmin, rest, method, res } = ctx;
  const notFound = () => send(res, 404, { error: 'Không tìm thấy hoặc bạn không có quyền', code: 'not_found' });
  const forbidden = () => send(res, 403, { error: 'Bạn không có quyền thực hiện thao tác này', code: 'forbidden' });
  const duplicate = () => send(res, 409, { error: 'Chất này đã có trong danh sách của lab', code: 'duplicate' });

  if (rest === '/chemicals' && method === 'GET') return send(res, 200, { chemicals: (await chemicals.forOrg(org.id, isAdmin)).map(present) });

  if (rest === '/chemicals' && method === 'POST') {
    if (!isAdmin) return forbidden();
    const input = parseNewChemical(await ctx.jsonBody(ctx.req));
    if (!input.ok) return send(res, 400, { error: input.error, code: input.code });
    const made = await chemicals.create(org.id, account.id, input.value);
    if (made.status === 'duplicate') return duplicate();
    if (made.status === 'limit') return send(res, 409, { error: 'Lab đã đạt số chất tối đa', code: 'limit' });
    if (made.status !== 'ok') return notFound();
    return send(res, 201, { chemical: present(made.row) });
  }

  const one = rest.match(/^\/chemicals\/([^/]+)$/);
  if (one && method === 'PATCH') {
    if (!isAdmin) return forbidden();
    if (!UUID_RE.test(one[1]!)) return notFound();
    const patch = parseChemicalPatch(await ctx.jsonBody(ctx.req));
    if (!patch.ok) return send(res, 400, { error: patch.error, code: patch.code });
    const changed = await chemicals.update(org.id, one[1]!, account.id, patch.value);
    if (changed.status === 'duplicate') return duplicate();
    if (changed.status !== 'ok') return notFound();
    return send(res, 200, { chemical: present(changed.row) });
  }
  return notFound();
}
