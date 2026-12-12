// project-tasks R2: a person newly given a step must be able to edit the step's project. Pure part; the route loads the people.
import { flattenProjects } from './project-tree.js';
import { stepAssignees } from './step-owners.js';

export interface AddedAssignee { projectId: string; userId: string; chain: string[]; }

/** People added to a step's assignees by `after` compared with `before`, with the project and its ancestors (nearest first).
 *  Assignees that were already on the step, or on a step that did not exist, do not count as added unless the step is new and names someone. */
export function addedAssignees(before: unknown, after: unknown): AddedAssignee[] {
  const old = new Map<string, Set<string>>();
  for (const project of flattenProjects((before as { projects?: unknown } | null)?.projects)) {
    for (const process of Array.isArray(project.own.processes) ? project.own.processes : []) {
      for (const step of Array.isArray(process?.steps) ? process.steps : []) {
        if (step && typeof step.id === 'string') old.set(step.id, new Set(stepAssignees(step)));
      }
    }
  }
  const flat = flattenProjects((after as { projects?: unknown } | null)?.projects);
  const parent = new Map(flat.map(project => [project.id, project.parentId]));
  const out: AddedAssignee[] = [];
  for (const project of flat) {
    const chain: string[] = [];
    const seen = new Set<string>();
    for (let id: string | null | undefined = project.id; id && !seen.has(id); id = parent.get(id)) { seen.add(id); chain.push(id); }
    for (const process of Array.isArray(project.own.processes) ? project.own.processes : []) {
      for (const step of Array.isArray(process?.steps) ? process.steps : []) {
        if (!step || typeof step.id !== 'string') continue;
        const had = old.get(step.id) ?? new Set<string>();
        for (const userId of stepAssignees(step)) if (!had.has(userId)) out.push({ projectId: project.id, userId, chain });
      }
    }
  }
  return out;
}
