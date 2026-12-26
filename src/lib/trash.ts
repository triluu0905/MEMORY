// Trash (specs/trash): pure helpers, no DOM and no I/O. Compiled for unit tests (tests/trash.mjs) and bundled into the app.
// A deleted sample, procedure, free flowchart or procedure step leaves its source array and goes into `project.trash`,
// so search, export, tasks and counts never see it. Restore puts it back and refuses when it would duplicate or overwrite data.
import { isPresent } from './trial-progress.js';

export const TRASH_DAYS = 30;
export const TRASH_MAX = 200;
export const PURGE_BATCH = 50;
const DAY = 86_400_000;

export type TrashKind = 'sample' | 'procedure' | 'flow' | 'pstep';
export interface Actor {
  id: string;
  name: string;
}
export interface TrashEntry {
  id: string;
  kind: TrashKind;
  label: string;
  deletedAt: number;
  deletedBy: Actor;
  at: { index: number; procId?: string };
  /** The whole sample, procedure (with its flow) or flowchart. For a procedure step: the step definition. */
  item: any;
  /** Procedure step only: the trial step each sample had at that position. */
  perSample?: { sampleId: string; step: any }[];
}
interface ProjectLike {
  samples: any[];
  processes: any[];
  flows: any[];
  trash?: TrashEntry[];
  children?: any[];
  id?: string;
}

export type MoveRequest =
  | { kind: 'sample' | 'procedure' | 'flow'; id: string }
  | { kind: 'pstep'; id: string; procId: string };
export type MoveResult =
  | { ok: true; entry: TrashEntry }
  | { ok: false; reason: 'full' | 'missing' };
export type Blocked =
  | 'missing'
  | 'archived'
  | 'exists'
  | 'procedure-missing'
  | 'code-taken'
  | 'steps-mismatch';
export type RestoreResult = { ok: true; entry: TrashEntry } | { ok: false; reason: Blocked };
export interface RestoreOptions {
  /** The project is inside an archived project. */
  archived?: boolean;
  /** Every sample code in use in the workspace (a new sample code is unique workspace-wide). */
  usedCodes?: ReadonlySet<string>;
  /** Replacement code chosen by the user when the old one is taken. */
  newCode?: string;
  /** Makes an empty trial step. `absent` marks a step the sample is not at (D-61, D-62): its trial carries `skip: true`. */
  blankStep: (absent: boolean) => any;
}

export function trashOf(project: ProjectLike): TrashEntry[] {
  if (!Array.isArray(project.trash)) project.trash = [];
  return project.trash;
}

const clamp = (index: number, length: number) => Math.max(0, Math.min(index, length));
const has = (list: any[], id: string) => list.some((item) => item && item.id === id);

/** Move one item into the project's trash. Nothing changes when it returns `ok: false`. */
export function moveToTrash(
  project: ProjectLike,
  request: MoveRequest,
  actor: Actor,
  now: number,
  entryId: string,
): MoveResult {
  const trash = trashOf(project);
  if (trash.length >= TRASH_MAX) return { ok: false, reason: 'full' };
  let entry: TrashEntry;
  if (request.kind === 'pstep') {
    const procedure = project.processes.find((p) => p.id === request.procId);
    const index = procedure ? procedure.steps.findIndex((s: any) => s.id === request.id) : -1;
    if (!procedure || index < 0) return { ok: false, reason: 'missing' };
    const def = procedure.steps.splice(index, 1)[0];
    const perSample: { sampleId: string; step: any }[] = [];
    for (const sample of project.samples) {
      if (
        sample.processId !== procedure.id ||
        !Array.isArray(sample.steps) ||
        index >= sample.steps.length
      )
        continue;
      perSample.push({ sampleId: sample.id, step: sample.steps.splice(index, 1)[0] });
    }
    entry = {
      id: entryId,
      kind: 'pstep',
      label: `${procedure.name || ''} · ${def.title || 'Bước ' + (index + 1)}`,
      deletedAt: now,
      deletedBy: actor,
      at: { index, procId: procedure.id },
      item: def,
      perSample,
    };
  } else {
    const list =
      request.kind === 'sample'
        ? project.samples
        : request.kind === 'procedure'
          ? project.processes
          : project.flows;
    const index = list.findIndex((x) => x.id === request.id);
    if (index < 0) return { ok: false, reason: 'missing' };
    const item = list.splice(index, 1)[0];
    entry = {
      id: entryId,
      kind: request.kind,
      label: (request.kind === 'sample' ? item.code : item.name) || '',
      deletedAt: now,
      deletedBy: actor,
      at: { index },
      item,
    };
  }
  trash.push(entry);
  return { ok: true, entry };
}

/** Put one trash entry back. All checks run first; the project changes only when it returns `ok: true`. */
export function restoreEntry(
  project: ProjectLike,
  entryId: string,
  options: RestoreOptions,
): RestoreResult {
  const trash = trashOf(project);
  const at = trash.findIndex((e) => e.id === entryId);
  if (at < 0) return { ok: false, reason: 'missing' };
  const entry = trash[at];
  if (options.archived) return { ok: false, reason: 'archived' };
  const index = entry.at.index;
  if (entry.kind === 'sample') {
    const sample = entry.item;
    if (has(project.samples, sample.id)) return { ok: false, reason: 'exists' };
    const procedure = sample.processId
      ? project.processes.find((p) => p.id === sample.processId)
      : null;
    if (sample.processId && !procedure) return { ok: false, reason: 'procedure-missing' };
    const code = options.newCode !== undefined ? options.newCode : sample.code;
    if (code && options.usedCodes?.has(code)) return { ok: false, reason: 'code-taken' };
    if (procedure) {
      const have = Array.isArray(sample.steps) ? sample.steps.length : 0;
      if (have > procedure.steps.length) return { ok: false, reason: 'steps-mismatch' };
      // A step added after the deletion is not one the sample was at (D-62). A sample with no step at all gets its first one.
      while (sample.steps.length < procedure.steps.length)
        sample.steps.push(options.blankStep(sample.steps.some((x: any) => isPresent(x))));
    }
    sample.code = code;
    project.samples.splice(clamp(index, project.samples.length), 0, sample);
  } else if (entry.kind === 'procedure') {
    if (has(project.processes, entry.item.id)) return { ok: false, reason: 'exists' };
    project.processes.splice(clamp(index, project.processes.length), 0, entry.item);
  } else if (entry.kind === 'flow') {
    if (has(project.flows, entry.item.id)) return { ok: false, reason: 'exists' };
    project.flows.splice(clamp(index, project.flows.length), 0, entry.item);
  } else {
    const procedure = project.processes.find((p) => p.id === entry.at.procId);
    if (!procedure) return { ok: false, reason: 'procedure-missing' };
    if (has(procedure.steps, entry.item.id)) return { ok: false, reason: 'exists' };
    const position = clamp(index, procedure.steps.length);
    procedure.steps.splice(position, 0, entry.item);
    const saved = new Map((entry.perSample || []).map((x) => [x.sampleId, x.step]));
    for (const sample of project.samples) {
      if (sample.processId !== procedure.id || !Array.isArray(sample.steps)) continue;
      // A sample made after the deletion, or itself in the trash then, was never at this step (D-62).
      sample.steps.splice(
        clamp(position, sample.steps.length),
        0,
        saved.get(sample.id) ?? options.blankStep(true),
      );
    }
  }
  trash.splice(at, 1);
  return { ok: true, entry };
}

/** Remove one entry for good. The caller deletes its files after the workspace saved. */
export function removeEntry(project: ProjectLike, entryId: string): TrashEntry | null {
  const trash = trashOf(project);
  const at = trash.findIndex((e) => e.id === entryId);
  return at < 0 ? null : trash.splice(at, 1)[0];
}

/** An entry whose deletion time lies in the future of `now` is never expired: a wrong clock must not purge early. */
export function expired(entry: TrashEntry, now: number): boolean {
  return (
    typeof entry.deletedAt === 'number' &&
    entry.deletedAt <= now &&
    now - entry.deletedAt >= TRASH_DAYS * DAY
  );
}

export function daysLeft(entry: TrashEntry, now: number): number {
  if (!(entry.deletedAt <= now)) return TRASH_DAYS;
  return Math.max(0, Math.ceil((entry.deletedAt + TRASH_DAYS * DAY - now) / DAY));
}

/** Remove expired entries, oldest first, at most `max`. `now` must be server time; without it nothing is purged. */
export function purgeExpired(
  project: ProjectLike,
  now: number | null,
  max = PURGE_BATCH,
): TrashEntry[] {
  if (now === null || !Number.isFinite(now)) return [];
  const old = trashOf(project)
    .filter((e) => expired(e, now))
    .sort((a, b) => a.deletedAt - b.deletedAt)
    .slice(0, max);
  const ids = new Set(old.map((e) => e.id));
  if (ids.size) project.trash = trashOf(project).filter((e) => !ids.has(e.id));
  return old;
}

/** Ids of the uploaded files an entry still holds (procedure file, trial images, other attached files). */
export function fileIds(entry: TrashEntry): string[] {
  const out = new Set<string>();
  const visit = (value: unknown, key: string): void => {
    if (Array.isArray(value)) {
      value.forEach((v) => visit(v, key));
      return;
    }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (
      (key === 'procFile' || key === 'file' || key === 'images' || key === 'files') &&
      typeof record.id === 'string'
    )
      out.add(record.id);
    for (const [k, v] of Object.entries(record)) visit(v, k);
  };
  visit(entry.item, '');
  (entry.perSample || []).forEach((x) => visit(x.step, ''));
  return [...out];
}

export interface TrashRow {
  project: ProjectLike;
  entry: TrashEntry;
}
/** Every trash entry of every project in the tree, newest first. `keep` filters projects (rights, project filter). */
export function allTrash(
  projects: any[],
  keep: (project: ProjectLike) => boolean = () => true,
): TrashRow[] {
  const rows: TrashRow[] = [];
  const walk = (list: any[]): void => {
    for (const project of list || []) {
      if (keep(project) && Array.isArray(project.trash))
        for (const entry of project.trash) rows.push({ project, entry });
      walk(project.children);
    }
  };
  walk(projects);
  return rows.sort((a, b) => b.entry.deletedAt - a.entry.deletedAt);
}
