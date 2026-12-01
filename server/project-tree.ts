// Project tree helpers for per-project edit rights (D-27). Server-only: the client never computes hashes.
import { createHash } from 'node:crypto';

export interface FlatProject { id: string; parentId: string | null; own: Record<string, unknown>; }

/** JSON with object keys sorted at every level, so jsonb key reordering does not change the hash. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().filter(key => object[key] !== undefined).map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(',')}}`;
}

/** Hash of a project's own fields. `children` is excluded: a child change must not change its parent's hash. */
export function canonicalHash(project: Record<string, unknown>): string {
  const { children: _children, ...own } = project;
  return createHash('sha1').update(canonical(own)).digest('hex');
}

/** Every project in the tree, parents before children, with the project's own fields (no `children`). */
export function flattenProjects(projects: unknown, parentId: string | null = null, out: FlatProject[] = []): FlatProject[] {
  if (!Array.isArray(projects)) return out;
  for (const item of projects) {
    if (!item || typeof item !== 'object' || typeof (item as { id?: unknown }).id !== 'string') continue;
    const { children, ...own } = item as Record<string, unknown>;
    out.push({ id: own.id as string, parentId, own });
    flattenProjects(children, own.id as string, out);
  }
  return out;
}

/** Merge hash of a project: its own fields plus its parent id (a move counts as a change). Children are excluded. */
export function projectHash(project: FlatProject): string {
  return canonicalHash({ ...project.own, '\u0000parent': project.parentId });
}
