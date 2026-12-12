// Per-project write check (D-27, FR-PA-03..06). Pure: no I/O. The route loads the data, this decides.
import { taskFieldsChanged } from './step-owners.js';
import { canonicalHash, flattenProjects, projectHash, type FlatProject } from './project-tree.js';

export type ProjectRole = 'owner' | 'editor';
export interface Actor {
  /** Personal workspace owner or business admin: may edit every project of the workspace. */
  privileged: boolean;
  /** The actor's rows in project_members for this workspace. */
  roles: ReadonlyMap<string, ProjectRole>;
}
export interface ProjectSync { upsert: { id: string; parentId: string | null; hash: string }[]; remove: string[]; created: string[]; }
export type Verdict = { ok: true; sync: ProjectSync } | { ok: false; status: 400 | 403; reason: string };

/** Fields that would name a project's owner inside the blob. Owners live only in project_members (FR-PA-04). */
const OWNER_FIELDS = ['owner', 'ownerId', 'owner_id', 'members', 'editors', 'ownerIds'];

/** Longest increasing subsequence of `values` (by position), as a set of indexes. */
function stableIndexes(values: number[]): Set<number> {
  const best: number[][] = values.map(() => []);
  let longest: number[] = [];
  values.forEach((value, index) => {
    let prefix: number[] = [];
    for (let before = 0; before < index; before++) if (values[before] < value && best[before].length > prefix.length) prefix = best[before];
    best[index] = [...prefix, index];
    if (best[index].length > longest.length) longest = best[index];
  });
  return new Set(longest);
}

/** Decide whether `actor` may turn workspace data `before` into `after` (both `{ projects, charts }`). Checks only what changed. */
export function checkProjectWrite(before: unknown, after: unknown, actor: Actor): Verdict {
  const old = new Map(flattenProjects((before as { projects?: unknown } | null)?.projects).map(project => [project.id, project]));
  const nextList = flattenProjects((after as { projects?: unknown } | null)?.projects);
  const next = new Map(nextList.map(project => [project.id, project]));
  if (next.size !== nextList.length) return { ok: false, status: 400, reason: 'Duplicate project id' };
  const deny = (reason: string): Verdict => ({ ok: false, status: 403, reason });

  const created = new Set<string>();
  for (const id of next.keys()) if (!old.has(id)) created.add(id);
  const parentOf = (id: string): string | null | undefined => (old.get(id) ?? next.get(id))?.parentId;
  /** Does the actor hold `role` (or better) on `id` or an ancestor? Projects created in this save are the actor's own. */
  const holds = (start: string | null, ownerOnly: boolean): boolean => {
    if (actor.privileged) return true;
    const seen = new Set<string>();
    for (let id = start; id !== null && id !== undefined && !seen.has(id); id = parentOf(id) ?? null) {
      seen.add(id);
      if (created.has(id)) return true;
      const role = actor.roles.get(id);
      if (role === 'owner' || (role === 'editor' && !ownerOnly)) return true;
    }
    return false;
  };
  const canEdit = (id: string | null) => id === null || holds(id, false);

  const upsert: ProjectSync['upsert'] = [];
  for (const [id, project] of next) {
    const prior: FlatProject | undefined = old.get(id);
    const hash = projectHash(project);
    const changed = !prior || canonicalHash(prior.own) !== canonicalHash(project.own);
    if (changed && OWNER_FIELDS.some(key => key in project.own)) return { ok: false, status: 400, reason: 'Owner fields are not accepted' };
    if (!prior) {
      if (!canEdit(project.parentId)) return deny('create');
    } else {
      if (changed && !canEdit(id)) return deny('edit');
      // project-tasks: purpose and tasks are for project owners and admins only.
      if (changed && taskFieldsChanged(prior.own, project.own) && !holds(id, true)) return deny('task');
      if (prior.parentId !== project.parentId && !(canEdit(id) && canEdit(prior.parentId) && canEdit(project.parentId))) return deny('move');
    }
    if (changed || (prior && prior.parentId !== project.parentId)) upsert.push({ id, parentId: project.parentId, hash });
  }
  for (const id of old.keys()) if (!next.has(id) && !holds(id, true)) return deny('delete');

  // Reorder: among siblings that kept their parent, the ones outside the longest stable run were moved.
  const groups = new Map<string | null, { before: string[]; after: string[] }>();
  const group = (parent: string | null) => groups.get(parent) ?? groups.set(parent, { before: [], after: [] }).get(parent)!;
  for (const project of old.values()) if (next.get(project.id)?.parentId === project.parentId) group(project.parentId).before.push(project.id);
  for (const project of next.values()) if (old.get(project.id)?.parentId === project.parentId && old.has(project.id)) group(project.parentId).after.push(project.id);
  for (const { before: was, after: now } of groups.values()) {
    const rank = new Map(was.map((id, index) => [id, index]));
    const stable = stableIndexes(now.map(id => rank.get(id)!));
    for (const [index, id] of now.entries()) if (!stable.has(index) && !canEdit(id)) return deny('reorder');
  }
  return { ok: true, sync: { upsert, remove: [...old.keys()].filter(id => !next.has(id)), created: [...created] } };
}
