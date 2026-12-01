/** FR-PC-07: who may change a step's owner. Pure helpers, no I/O. */

const MAX_DEPTH = 12;

function plain(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Map of step id to owner id (null when unassigned) for every step of every process, sub-projects included. */
export function stepOwners(projects: unknown, out: Map<string, string | null> = new Map(), depth = 0): Map<string, string | null> {
  if (!Array.isArray(projects) || depth > MAX_DEPTH) return out;
  for (const project of projects) {
    if (!plain(project)) continue;
    if (Array.isArray(project.processes)) {
      for (const process of project.processes) {
        if (!plain(process) || !Array.isArray(process.steps)) continue;
        for (const step of process.steps) {
          if (plain(step) && typeof step.id === 'string') out.set(step.id, typeof step.ownerId === 'string' && step.ownerId ? step.ownerId : null);
        }
      }
    }
    stepOwners(project.children, out, depth + 1);
  }
  return out;
}

/** Returns a reason when `after` changes who owns a step compared with `before`, otherwise null.
 *  A step that exists in both must keep its owner. A new step may only be unassigned.
 *  Removed steps are fine: deleting a step is an edit, not an assignment. */
export function ownerChangeProblem(before: unknown, after: unknown): string | null {
  const old = stepOwners((before as { projects?: unknown } | null)?.projects);
  const next = stepOwners((after as { projects?: unknown } | null)?.projects);
  for (const [id, owner] of next) {
    if (old.has(id) ? old.get(id) !== owner : owner !== null) return `step ${id}`;
  }
  return null;
}
