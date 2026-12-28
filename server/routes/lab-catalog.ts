// Lab catalog. The workspace route reads what a project's dialogs and exports show;
// writes live under a lab (see server/business.ts), where its admin is already known.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { UUID_RE } from '../patterns.js';
import { parseBuiltIn, parseField, parseNewItem, parseReportHeader } from '../lab-catalog-input.js';
import type { CatalogWrite, LabCatalogRepository } from '../repositories/lab-catalog.js';
import { send } from '../http.js';
import { type AccountCtx, type Route, route } from './route.js';

async function forWorkspace({ res, url, deps, account }: AccountCtx): Promise<void> {
  const workspaceId = url.searchParams.get('workspace') || account.id;
  const access = await deps.access.accessFor(account, workspaceId);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  send(res, 200, await deps.repos.labCatalog.get(access.organizationId));
}

export const labCatalogRoutes: Route<AccountCtx>[] = [route('GET', '/api/lab-catalog', forWorkspace)];

export type LabCatalogContext = {
  labCatalog: LabCatalogRepository;
  org: { id: string };
  account: { id: string };
  isAdmin: boolean;
  rest: string; // '/report-header', '/catalog' or '/catalog/...'
  method: string;
  req: IncomingMessage;
  res: ServerResponse;
  jsonBody: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  send: (res: ServerResponse, status: number, value: unknown) => void;
};

/** The lab's catalog: members read it, admins change it. Caller has already resolved the lab and blocked suspended writes. */
export async function handleLabCatalog(ctx: LabCatalogContext): Promise<void> {
  const { labCatalog, org, account, isAdmin, rest, method, res, send } = ctx;
  const notFound = () => send(res, 404, { error: 'Không tìm thấy hoặc bạn không có quyền', code: 'not_found' });
  const reply = (status: number, result: CatalogWrite) => {
    if (result.status === 'duplicate') return send(res, 409, { error: 'Mục này đã có trong danh mục của lab', code: 'duplicate' });
    if (result.status === 'limit') return send(res, 409, { error: 'Danh mục của lab đã đầy', code: 'limit' });
    if (result.status === 'missing') return notFound();
    send(res, status, { item: result.item });
  };

  if (rest === '/catalog' && method === 'GET') return send(res, 200, await labCatalog.get(org.id));

  const itemId = rest.startsWith('/catalog/') ? rest.slice('/catalog/'.length) : '';
  const action =
    rest === '/catalog' && method === 'POST' ? 'add'
    : rest === '/report-header' && method === 'PUT' ? 'header'
    : rest === '/catalog/built-in' && method === 'PUT' ? 'built-in'
    : UUID_RE.test(itemId) && (method === 'PATCH' || method === 'DELETE') ? 'item'
    : null;
  if (!action) return notFound();
  if (!isAdmin) return send(res, 403, { error: 'Bạn không có quyền thực hiện thao tác này', code: 'forbidden' });

  if (action === 'item' && method === 'DELETE') {
    return (await labCatalog.remove(org.id, itemId)) ? send(res, 200, { ok: true }) : notFound();
  }
  const body = await ctx.jsonBody(ctx.req);
  if (action === 'add') {
    const input = parseNewItem(body);
    if (!input.ok) return send(res, 400, { error: input.error, code: input.code });
    return reply(201, await labCatalog.add(org.id, account.id, input.value));
  }
  if (action === 'header') {
    const header = parseReportHeader(body);
    if (!header.ok) return send(res, 400, { error: header.error, code: header.code });
    await labCatalog.setHeader(org.id, header.value);
    return send(res, 200, { header: header.value });
  }
  if (action === 'built-in') {
    const input = parseBuiltIn(body);
    if (!input.ok) return send(res, 400, { error: input.error, code: input.code });
    await labCatalog.setBuiltInHidden(org.id, account.id, input.value.name, input.value.hidden);
    return send(res, 200, { ok: true });
  }
  const field = parseField(body);
  if (!field.ok) return send(res, 400, { error: field.error, code: field.code });
  reply(200, await labCatalog.updateField(org.id, itemId, field.value));
}
