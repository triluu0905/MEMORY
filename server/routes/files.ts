import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { body, send } from '../http.js';
import { route, UUID, type AccountCtx, type Route } from './route.js';

const maxFile = 20 * 1024 * 1024;
const maxUserFiles = 1024 * 1024 * 1024;
const inlineTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

async function upload({ req, res, url, deps, account }: AccountCtx): Promise<void> {
  const access = await deps.access.forRequest(account, url, true);
  if (!access) return send(res, 403, { error: 'You do not have permission to add files to this workspace' });
  let name: string;
  try { name = decodeURIComponent(String(req.headers['x-file-name'] || '')).slice(0, 255); }
  catch { return send(res, 400, { error: 'Invalid file name' }); }
  if (!name) return send(res, 400, { error: 'File name required' });
  const used = await deps.repos.attachments.usedBytes(access.ownerId);
  if (used >= maxUserFiles) return send(res, 413, { error: 'Storage quota exceeded' });
  const content = await body(req, maxFile), id = randomUUID(), storedName = randomUUID();
  if (used + content.length > maxUserFiles) return send(res, 413, { error: 'Storage quota exceeded' });
  await deps.files.put(storedName, content);
  try { await deps.repos.attachments.add({ id, ownerId: access.ownerId, name, mime: String(req.headers['content-type'] || 'application/octet-stream').slice(0, 100), size: content.length, storedName }); }
  catch (error) { await deps.files.remove(storedName); throw error; }
  return send(res, 201, { id, name, size: content.length });
}

async function download({ res, url, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const access = await deps.access.forRequest(account, url);
  if (!access) return send(res, 403, { error: 'Workspace access denied' });
  const file = await deps.repos.attachments.find(m[1]!, access.ownerId);
  if (!file) return send(res, 404, { error: 'Not found' });
  const stream = await deps.files.open(file.stored_name);
  if (!stream) { console.error(`Attachment ${file.id} has a database row but no stored file`); return send(res, 404, { error: 'File missing', code: 'file_missing' }); }
  const inline = url.searchParams.get('view') === '1' && inlineTypes.includes(file.mime);
  res.writeHead(200, { 'content-type': file.mime, 'content-length': file.size_bytes, 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'x-content-type-options': 'nosniff', 'content-security-policy': 'sandbox', 'cache-control': 'private, no-store' });
  // pipeline closes both ends on a read error, so one broken file ends one reply, not the server.
  await pipeline(stream, res).catch(error => console.error(`Attachment ${file.id} stream failed:`, (error as Error).message));
}

async function remove({ res, url, deps, account }: AccountCtx, m: RegExpMatchArray): Promise<void> {
  const access = await deps.access.forRequest(account, url, true);
  if (!access) return send(res, 403, { error: 'You do not have permission to remove files from this workspace' });
  const storedName = await deps.repos.attachments.remove(m[1]!, access.ownerId);
  if (!storedName) return send(res, 404, { error: 'Not found' });
  await deps.files.remove(storedName);
  return send(res, 200, { ok: true });
}

export const fileRoutes: Route<AccountCtx>[] = [
  route('POST', '/api/files', upload),
  route('GET', `/api/files/(${UUID})`, download),
  route('DELETE', `/api/files/(${UUID})`, remove)
];
