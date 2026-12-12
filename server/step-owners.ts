/** FR-PC-07, project-tasks: who may change a step's task (assignees, due date, note) or a project's purpose. Pure helpers, no I/O. */

const MAX_DEPTH = 12;

function plain(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Assignees of a step. The old single `ownerId` still counts until every workspace has been saved once. */
export function stepAssignees(step: Record<string, unknown>): string[] {
  const ids = Array.isArray(step.assigneeIds) ? step.assigneeIds.filter((id): id is string => typeof id === 'string' && id !== '') : [];
  if (!ids.length && typeof step.ownerId === 'string' && step.ownerId) ids.push(step.ownerId);
  return [...new Set(ids)].sort();
}

/** Stable text of everything about a step's task. Empty string means an untouched, unassigned task. */
function stepSignature(step: Record<string, unknown>): string {
  const ids = stepAssignees(step);
  const due = typeof step.due === 'string' ? step.due : '';
  const note = typeof step.taskNote === 'string' ? step.taskNote : '';
  return ids.length || due || note ? JSON.stringify([ids, due, note]) : '';
}

/** Map of step id to task signature for the steps of one project's processes (children not included). */
export function projectStepTasks(processes: unknown, out: Map<string, string> = new Map()): Map<string, string> {
  if (!Array.isArray(processes)) return out;
  for (const process of processes) {
    if (!plain(process) || !Array.isArray(process.steps)) continue;
    for (const step of process.steps) if (plain(step) && typeof step.id === 'string') out.set(step.id, stepSignature(step));
  }
  return out;
}

/** True when `after` changes the purpose or a task compared with `before`, for one project's own fields.
 *  A step that exists in both must keep its task. A new step may only be an empty task. Removed steps are fine. */
export function taskFieldsChanged(before: Record<string, unknown> | undefined, after: Record<string, unknown>): boolean {
  const purpose = (own: Record<string, unknown> | undefined) => (typeof own?.purpose === 'string' ? own.purpose : '');
  if (purpose(before) !== purpose(after)) return true;
  const old = projectStepTasks(before?.processes);
  for (const [id, sig] of projectStepTasks(after.processes)) {
    if (old.has(id) ? old.get(id) !== sig : sig !== '') return true;
  }
  return false;
}

/** Map of step id to task signature for every step of every process, sub-projects included. */
export function allStepTasks(projects: unknown, out: Map<string, string> = new Map(), depth = 0): Map<string, string> {
  if (!Array.isArray(projects) || depth > MAX_DEPTH) return out;
  for (const project of projects) {
    if (!plain(project)) continue;
    projectStepTasks(project.processes, out);
    allStepTasks(project.children, out, depth + 1);
  }
  return out;
}

/** Returns a reason when `after` changes a step's task compared with `before`, otherwise null (whole workspace). */
export function ownerChangeProblem(before: unknown, after: unknown): string | null {
  const old = allStepTasks((before as { projects?: unknown } | null)?.projects);
  const next = allStepTasks((after as { projects?: unknown } | null)?.projects);
  for (const [id, sig] of next) {
    if (old.has(id) ? old.get(id) !== sig : sig !== '') return `step ${id}`;
  }
  return null;
}

/** Kept for older callers and tests. */
export const stepOwners = allStepTasks;
