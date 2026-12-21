import type { WorkspaceRepository } from './repositories/workspaces.js';
import type { ProjectAccessRepository } from './repositories/project-access.js';
import { checkProjectWrite } from './project-access.js';
import { stepAssignees } from './step-owners.js';

type Json = Record<string, unknown>;
const plain = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const MAX_ATTEMPTS = 3;

/** R10: a person who lost edit rights on a project leaves the tasks of that project and of its sub-projects they can no longer edit. Retries on a concurrent save. */
export async function stripAssignee(
  repos: { workspaces: WorkspaceRepository; projects: ProjectAccessRepository },
  workspaceId: string, projectId: string, userId: string, actor: { id: string; name: string }
): Promise<number> {
  const access = await repos.workspaces.accessRow(workspaceId, userId);
  const who = access ? (await repos.workspaces.people(workspaceId, access.organization_id)).find(person => person.id === userId)?.name : undefined;
  // The workspace owner and business admins edit everything, so they keep their tasks.
  if (access && (access.kind === 'personal' ? access.workspace_role === 'owner' : access.org_role === 'admin')) return 0;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const [current, roles] = await Promise.all([repos.workspaces.load(workspaceId), repos.workspaces.projectRoles(workspaceId, userId)]);
    const data = current?.data as { projects?: unknown; log?: unknown } | undefined;
    if (!data || !Array.isArray(data.projects)) return 0;
    const next = structuredClone(data) as { projects: Json[]; log?: Json[] };
    let removed = 0;
    const visit = (list: unknown, inherited: boolean, inside: boolean): void => {
      if (!Array.isArray(list)) return;
      for (const project of list) {
        if (!plain(project)) continue;
        const id = String(project.id ?? '');
        const holds = inherited || roles.has(id);
        const within = inside || id === projectId;
        if (within && !holds && Array.isArray(project.processes)) {
          const before = removed;
          // Steps inside the project's trash count too, so a restore never brings back a person without rights (trash item 16).
          const trashed = (Array.isArray(project.trash) ? project.trash : []).filter(plain);
          const lists = [
            ...project.processes.filter(plain).map(process => process.steps),
            ...trashed.filter(entry => entry.kind === 'procedure' && plain(entry.item)).map(entry => (entry.item as Json).steps),
            trashed.filter(entry => entry.kind === 'pstep').map(entry => entry.item),
          ];
          for (const steps of lists) {
            if (!Array.isArray(steps)) continue;
            for (const step of steps) {
              if (!plain(step)) continue;
              const ids = stepAssignees(step);
              if (!ids.includes(userId)) continue;
              step.assigneeIds = ids.filter(x => x !== userId);
              delete step.ownerId;
              removed++;
            }
          }
          if (removed > before) {
            const log = Array.isArray(next.log) ? next.log : (next.log = []);
            log.unshift({ t: Date.now(), m: `Gỡ ${who ?? 'một người'} khỏi task của dự án ${String(project.name ?? '')} vì không còn quyền sửa`, p: id });
            next.log = log.slice(0, 30);
          }
        }
        visit(project.children, holds, within);
      }
    };
    visit(next.projects, false, false);
    if (!removed) return 0;
    const verdict = checkProjectWrite(data, next, { privileged: true, roles: new Map() });
    if (!verdict.ok) return 0;
    const saved = await repos.workspaces.save(workspaceId, Number(current!.revision), next, actor, verdict.sync);
    if (saved.conflict) continue;
    await repos.projects.recordChanges(workspaceId, actor.id, data, next, verdict.sync.upsert.map(item => item.id));
    return removed;
  }
  throw new Error('Workspace changed elsewhere');
}
