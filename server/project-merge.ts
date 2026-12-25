// Per-project three-way merge for PUT /api/workspace (D-27, FR-PA-14). Pure: no I/O.
// `base` holds the hashes the client saw when it loaded; the server never trusts a hash computed by the client.
import { canonicalHash, flattenProjects, projectHash, type FlatProject } from './project-tree.js';

export type Hashes = Record<string, string>;
export type Conflict = { id: string; name: string };
export type MergeResult = { ok: true; data: Record<string, unknown>; stale: string[] } | { ok: false; conflicts: Conflict[] };

type Chart = Record<string, unknown>;
const CHART = 'chart:';
const WHOLE = 'charts';

function charts(data: unknown): Chart[] {
  const list = (data as { charts?: unknown } | null)?.charts;
  return Array.isArray(list) ? list.filter((item): item is Chart => !!item && typeof item === 'object' && !Array.isArray(item)) : [];
}
/** Charts merge one by one when every chart has a unique string id, otherwise the whole array is one unit. */
function keyed(list: Chart[]): boolean {
  return new Set(list.map(chart => chart.id)).size === list.length && list.every(chart => typeof chart.id === 'string');
}

/** Hash of every project (by id) and every chart (`chart:<id>`, or `charts` when charts have no ids). */
export function workspaceHashes(data: unknown): Hashes {
  const out: Hashes = {};
  for (const project of flattenProjects((data as { projects?: unknown } | null)?.projects)) out[project.id] = projectHash(project);
  const list = charts(data);
  if (keyed(list)) for (const chart of list) out[CHART + (chart.id as string)] = canonicalHash(chart);
  else out[WHOLE] = canonicalHash({ charts: list });
  return out;
}

type Pick = 'server' | 'client' | 'conflict';
/** Three-way decision for one item. `base` is undefined when the client never saw it. */
function decide(server: string, client: string, base: string | undefined): { pick: Pick; stale: boolean } {
  if (base === undefined) return client === server ? { pick: 'server', stale: false } : { pick: 'conflict', stale: false };
  const clientChanged = client !== base, serverChanged = server !== base;
  if (!clientChanged) return { pick: 'server', stale: serverChanged };
  if (!serverChanged || client === server) return { pick: 'client', stale: false };
  return { pick: 'conflict', stale: false };
}

function mergeProjects(server: FlatProject[], client: FlatProject[], base: Hashes, conflicts: Conflict[], stale: string[]): Map<string, FlatProject> {
  const s = new Map(server.map(project => [project.id, project]));
  const c = new Map(client.map(project => [project.id, project]));
  const final = new Map<string, FlatProject>();
  const name = (project: FlatProject) => String(project.own.name ?? project.id);
  for (const [id, mine] of c) {
    const theirs = s.get(id);
    if (!theirs) {
      if (base[id] === undefined) final.set(id, mine);          // genuinely new
      else if (projectHash(mine) !== base[id]) conflicts.push({ id, name: name(mine) }); // edited here, deleted there
      else stale.push(id);                                      // deleted there, untouched here: stays deleted
      continue;
    }
    const { pick, stale: old } = decide(projectHash(theirs), projectHash(mine), base[id]);
    if (old) stale.push(id);
    if (pick === 'conflict') conflicts.push({ id, name: name(theirs) });
    else final.set(id, pick === 'client' ? mine : theirs);
  }
  for (const [id, theirs] of s) {
    if (c.has(id)) continue;
    if (base[id] === undefined) { final.set(id, theirs); stale.push(id); } // client never saw it
    else if (projectHash(theirs) !== base[id]) conflicts.push({ id, name: name(theirs) }); // deleted here, edited there
  }
  return final;
}

/** Sibling order: the server's order first, then moved-in and new projects after their nearest earlier client sibling. */
function tree(final: Map<string, FlatProject>, server: FlatProject[], client: FlatProject[], conflicts: Conflict[]): unknown[] {
  const orderOf = (list: FlatProject[]) => { const out = new Map<string | null, string[]>(); for (const p of list) (out.get(p.parentId) ?? out.set(p.parentId, []).get(p.parentId)!).push(p.id); return out; };
  const serverOrder = orderOf(server), clientOrder = orderOf(client);
  const kids = new Map<string | null, string[]>();
  for (const [parent, ids] of serverOrder) kids.set(parent, ids.filter(id => final.get(id)?.parentId === parent));
  for (const project of final.values()) {
    const list = kids.get(project.parentId) ?? kids.set(project.parentId, []).get(project.parentId)!;
    if (list.includes(project.id)) continue;
    const siblings = clientOrder.get(project.parentId) ?? [];
    let at = 0;
    for (let i = siblings.indexOf(project.id) - 1; i >= 0; i--) { const found = list.indexOf(siblings[i]); if (found >= 0) { at = found + 1; break; } }
    list.splice(at, 0, project.id);
  }
  const placed = new Set<string>();
  const build = (parent: string | null): unknown[] => (kids.get(parent) ?? []).map(id => { placed.add(id); return { ...final.get(id)!.own, children: build(id) }; });
  const roots = build(null);
  for (const [id, project] of final) if (!placed.has(id)) conflicts.push({ id: project.parentId ?? id, name: String(final.get(project.parentId ?? id)?.own.name ?? id) }); // orphan or cycle
  return roots;
}

function mergeCharts(server: Chart[], client: Chart[], base: Hashes, conflicts: Conflict[], stale: string[]): Chart[] {
  if (!keyed(server) || !keyed(client)) {
    const { pick, stale: old } = decide(canonicalHash({ charts: server }), canonicalHash({ charts: client }), base[WHOLE]);
    if (old) stale.push(WHOLE);
    if (pick === 'conflict') { conflicts.push({ id: WHOLE, name: WHOLE }); return server; }
    return pick === 'client' ? client : server;
  }
  const s = new Map(server.map(chart => [chart.id as string, chart])), c = new Map(client.map(chart => [chart.id as string, chart]));
  const final = new Map<string, Chart>();
  const label = (chart: Chart) => String(chart.title ?? chart.name ?? chart.id);
  for (const [id, mine] of c) {
    const key = CHART + id, theirs = s.get(id);
    if (!theirs) {
      if (base[key] === undefined) final.set(id, mine);
      else if (canonicalHash(mine) !== base[key]) conflicts.push({ id: key, name: label(mine) });
      else stale.push(key);
      continue;
    }
    const { pick, stale: old } = decide(canonicalHash(theirs), canonicalHash(mine), base[key]);
    if (old) stale.push(key);
    if (pick === 'conflict') conflicts.push({ id: key, name: label(theirs) }); else final.set(id, pick === 'client' ? mine : theirs);
  }
  for (const [id, theirs] of s) {
    if (c.has(id)) continue;
    const key = CHART + id;
    if (base[key] === undefined) { final.set(id, theirs); stale.push(key); }
    else if (canonicalHash(theirs) !== base[key]) conflicts.push({ id: key, name: label(theirs) });
  }
  const order = server.map(chart => chart.id as string).filter(id => final.has(id));
  const clientIds = client.map(chart => chart.id as string);
  for (const id of final.keys()) {
    if (order.includes(id)) continue;
    let at = 0;
    for (let i = clientIds.indexOf(id) - 1; i >= 0; i--) { const found = order.indexOf(clientIds[i]); if (found >= 0) { at = found + 1; break; } }
    order.splice(at, 0, id);
  }
  return order.map(id => final.get(id)!);
}

/** True when the client's base is exactly the server's current content, so its document may be written as it is. */
export function sameHashes(a: Hashes, b: Hashes): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
}

/**
 * Hashes the client must send as `base` next time: they describe the copy the client HOLDS, not what was saved (D-69).
 * An item the client is behind on keeps its old base hash; an item it has never seen is left out.
 * Sending the saved hashes instead would make the next save look like a deliberate revert or delete.
 */
export function heldHashes(client: unknown, base: Hashes, saved: unknown): Hashes {
  const held = workspaceHashes(client), now = workspaceHashes(saved), out: Hashes = {};
  for (const id of Object.keys(held)) {
    if (held[id] === now[id]) out[id] = held[id];
    else if (base[id] !== undefined) out[id] = base[id];
  }
  return out;
}

/** Merge `client` into `server` using the hashes the client loaded. Conflicts reject the whole save (P29). */
export function mergeWorkspace(server: unknown, client: unknown, base: Hashes): MergeResult {
  const conflicts: Conflict[] = [], stale: string[] = [];
  const serverFlat = flattenProjects((server as { projects?: unknown } | null)?.projects);
  const clientFlat = flattenProjects((client as { projects?: unknown } | null)?.projects);
  const final = mergeProjects(serverFlat, clientFlat, base, conflicts, stale);
  const projects = tree(final, serverFlat, clientFlat, conflicts);
  const mergedCharts = mergeCharts(charts(server), charts(client), base, conflicts, stale);
  if (conflicts.length) return { ok: false, conflicts: [...new Map(conflicts.map(item => [item.id, item])).values()] };
  return { ok: true, data: { ...(server as Record<string, unknown> | null ?? {}), projects, charts: mergedCharts }, stale };
}
