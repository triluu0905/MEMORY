// project-tasks: pure task status. A task is one process step; its status is derived, never stored (PRODUCT.md, "Trạng thái task").
// Compiled for unit tests (tests/task-status.mjs) and bundled into the app. No DOM.

export type TaskState = 'chua' | 'dang' | 'xong';
export interface TaskStatus { x: number; y: number; state: TaskState; overdue: boolean }
interface TrialLike { done?: unknown; skip?: unknown }
interface SampleLike { processId?: string; steps?: TrialLike[] }

export const STATE_LABEL: Record<TaskState, string> = { chua: 'Chưa bắt đầu', dang: 'Đang làm', xong: 'Hoàn thành' };

/** Today as YYYY-MM-DD in the viewer's local time. */
export function todayLocal(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** x trials done out of y trials of step `index`, counted over the samples of the process. */
export function taskStatus(samples: SampleLike[], processId: string, index: number, due: string | null | undefined, today: string): TaskStatus {
  let x = 0, y = 0;
  for (const sample of samples) {
    if (sample.processId !== processId) continue;
    const trial = sample.steps?.[index];
    if (!trial || trial.skip) continue;
    y++;
    if (trial.done) x++;
  }
  const state: TaskState = x === 0 ? 'chua' : x === y && y >= 1 ? 'xong' : 'dang';
  const overdue = typeof due === 'string' && due !== '' && due < today && state !== 'xong';
  return { x, y, state, overdue };
}

/** Assignee ids of a step; the old single `ownerId` counts until the workspace is saved once. */
export function assigneesOf(step: { assigneeIds?: unknown; ownerId?: unknown }): string[] {
  const ids = Array.isArray(step.assigneeIds) ? step.assigneeIds.filter((id): id is string => typeof id === 'string' && id !== '') : [];
  if (!ids.length && typeof step.ownerId === 'string' && step.ownerId) ids.push(step.ownerId);
  return [...new Set(ids)];
}

/** Up to three names, then "+n". */
export function namesLabel(names: string[]): string {
  if (!names.length) return 'Chưa giao';
  return names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3}`;
}
