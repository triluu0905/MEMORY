/** Checks a workspace document before it is stored. Identifier fields must be plain tokens so they can never carry markup. */
import { projectAnalysisProblem } from './analysis-validate.js';
import { FIELDS_MAX, FIELD_NAME_MAX, FIELD_UNIT_MAX, FIELD_VALUE_MAX, isFieldId } from '../src/lib/step-fields.js';
import { TRASH_MAX } from '../src/lib/trash.js';
const TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const ID_KEYS = new Set(['id', 'project', 'tpl', 'status', 'sid', 'pid']);
const MAX_DEPTH = 24;
const MAX_NODES = 400_000;
const SAFE_SRC = /^(data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]*|\/api\/files\/[A-Za-z0-9_-]{1,64}(\?view=1)?)$/;

export type ValidationResult = { ok: true } | { ok: false; reason: string };

/** Limits for a sample's flowchart (specs/flowchart/PRODUCT.md items 20 and 24). */
export const FLOW_LIMITS = { nodes: 60, edges: 120, text: 500, coordinate: 100_000 } as const;
const FLOW_NODE_TYPES = new Set(['step', 'decision', 'product', 'start']);
const FLOW_LABELS = new Set(['', 'yes', 'no']);
const NODE_KEYS = new Set(['id', 'type', 'x', 'y', 'title', 'params', 'equip', 'w', 'fs', 'stepId']);
const EDGE_KEYS = new Set(['id', 'fromId', 'toId', 'label', 'bend']);
const TEXT_KEYS = ['title', 'params', 'equip'] as const;

function plain(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function onlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every(key => allowed.has(key));
}
function coordinate(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= FLOW_LIMITS.coordinate;
}

/** Checks one flowchart. Returns a reason when it must be refused, otherwise null. Pure, so tests can call it directly. */
export function flowProblem(flow: unknown): string | null {
  if (!plain(flow) || !onlyKeys(flow, new Set(['v', 'nodes', 'edges'])) || flow.v !== 1) return 'bad flow';
  if (!Array.isArray(flow.nodes) || !Array.isArray(flow.edges)) return 'bad flow';
  if (flow.nodes.length > FLOW_LIMITS.nodes) return 'too many flow nodes';
  if (flow.edges.length > FLOW_LIMITS.edges) return 'too many flow edges';
  const types = new Map<string, string>();
  for (const node of flow.nodes) {
    if (!plain(node) || !onlyKeys(node, NODE_KEYS)) return 'bad flow node';
    if (typeof node.id !== 'string' || !TOKEN.test(node.id) || types.has(node.id)) return 'bad flow node id';
    if (typeof node.type !== 'string' || !FLOW_NODE_TYPES.has(node.type)) return 'bad flow node type';
    if (!coordinate(node.x) || !coordinate(node.y)) return 'bad flow coordinate';
    if (node.w !== undefined && !(typeof node.w === 'number' && Number.isFinite(node.w) && node.w >= 100 && node.w <= 600)) return 'bad flow width';
    if (node.fs !== undefined && !(typeof node.fs === 'number' && Number.isFinite(node.fs) && node.fs >= 8 && node.fs <= 32)) return 'bad flow text size';
    for (const key of TEXT_KEYS) {
      const text = node[key];
      if (text === undefined) continue;
      if (typeof text !== 'string' || text.length > FLOW_LIMITS.text) return `bad flow ${key}`;
      if (key !== 'title' && node.type !== 'step' && text !== '') return `bad flow ${key}`;
    }
    if (node.stepId !== undefined && (node.type !== 'step' || typeof node.stepId !== 'string' || !TOKEN.test(node.stepId))) return 'bad flow stepId';
    types.set(node.id, node.type);
  }
  const edgeIds = new Set<string>();
  const pairs = new Set<string>();
  const outgoing = new Map<string, string[]>();
  for (const edge of flow.edges) {
    if (!plain(edge) || !onlyKeys(edge, EDGE_KEYS)) return 'bad flow edge';
    if (typeof edge.id !== 'string' || !TOKEN.test(edge.id) || edgeIds.has(edge.id)) return 'bad flow edge id';
    const { fromId, toId } = edge;
    if (typeof fromId !== 'string' || typeof toId !== 'string' || !types.has(fromId) || !types.has(toId)) return 'flow edge points nowhere';
    if (fromId === toId) return 'flow edge loops to itself';
    if (edge.bend !== undefined && !coordinate(edge.bend)) return 'bad flow bend';
    const label = edge.label === undefined ? '' : edge.label;
    if (typeof label !== 'string' || !FLOW_LABELS.has(label)) return 'bad flow label';
    const pair = `${fromId}>${toId}>${label}`;
    if (pairs.has(pair)) return 'duplicate flow edge';
    edgeIds.add(edge.id);
    pairs.add(pair);
    outgoing.set(fromId, [...(outgoing.get(fromId) || []), label]);
  }
  for (const [id, labels] of outgoing) {
    const type = types.get(id);
    if (type === 'product') return 'product has an outgoing edge';
    if (type === 'decision') {
      if (labels.length > 2) return 'decision has more than two outgoing edges';
      if (labels.some(label => label === '')) return 'decision edge needs a yes or no label';
      if (new Set(labels).size !== labels.length) return 'decision labels repeat';
    } else if (labels.some(label => label !== '')) return 'only decisions have labels';
  }
  return null;
}

export const TASK_LIMITS = { purpose: 2000, note: 1000 } as const;
const DUE = /^\d{4}-\d{2}-\d{2}$/;

/** Checks a step's task fields. Returns a reason or null. */
export function taskProblem(step: Record<string, unknown>): string | null {
  if (step.assigneeIds !== undefined) {
    if (!Array.isArray(step.assigneeIds)) return 'bad assigneeIds';
    const seen = new Set<string>();
    for (const id of step.assigneeIds) {
      if (typeof id !== 'string' || !TOKEN.test(id) || seen.has(id)) return 'bad assigneeIds';
      seen.add(id);
    }
  }
  if (step.due !== undefined && step.due !== null && step.due !== '') {
    if (typeof step.due !== 'string' || !DUE.test(step.due) || Number.isNaN(Date.parse(step.due))) return 'bad due';
  }
  if (step.taskNote !== undefined && (typeof step.taskNote !== 'string' || step.taskNote.length > TASK_LIMITS.note)) return 'bad taskNote';
  return null;
}

const FIELD_KEYS = new Set(['id', 'name', 'unit', 'hidden']);
const VALUE_KEYS = new Set(['v']);

/**
 * Checks the user's own fields of a procedure step (specs/step-fields). Returns a reason or null.
 * Two equal names are accepted: refusing them would block every save, and the dialog already prevents it.
 */
export function stepFieldsProblem(step: Record<string, unknown>): string | null {
  if (step.fields === undefined) return null;
  if (!Array.isArray(step.fields) || step.fields.length > FIELDS_MAX) return 'bad step fields';
  const seen = new Set<string>();
  for (const field of step.fields) {
    if (!plain(field) || !onlyKeys(field, FIELD_KEYS)) return 'bad step field';
    if (!isFieldId(field.id) || seen.has(field.id)) return 'bad step field id';
    if (typeof field.name !== 'string' || !field.name.trim() || field.name.length > FIELD_NAME_MAX) return 'bad step field name';
    if (typeof field.unit !== 'string' || field.unit.length > FIELD_UNIT_MAX) return 'bad step field unit';
    if (field.hidden !== undefined && typeof field.hidden !== 'boolean') return 'bad step field hidden';
    seen.add(field.id);
  }
  return null;
}

/** Checks the field values of a list of trials. A value whose field is gone is accepted, so no save loses it. */
export function trialValuesProblem(trials: unknown): string | null {
  if (!Array.isArray(trials)) return null;
  for (const trial of trials) {
    if (!plain(trial) || trial.values === undefined) continue;
    if (!plain(trial.values)) return 'bad field values';
    for (const [id, value] of Object.entries(trial.values)) {
      if (!isFieldId(id)) return 'bad field value id';
      if (!plain(value) || !onlyKeys(value, VALUE_KEYS) || typeof value.v !== 'string' || value.v.length > FIELD_VALUE_MAX) return 'bad field value';
    }
  }
  return null;
}

const TRASH_KINDS = new Set(['sample', 'procedure', 'flow', 'pstep']);

/** Checks a project's trash list (specs/trash/TECH.md). Returns a reason or null. */
export function trashProblem(trash: unknown): string | null {
  if (trash === undefined) return null;
  if (!Array.isArray(trash) || trash.length > TRASH_MAX) return 'bad trash';
  const seen = new Set<string>();
  for (const entry of trash) {
    if (!plain(entry) || typeof entry.id !== 'string' || !TOKEN.test(entry.id) || seen.has(entry.id)) return 'bad trash entry';
    seen.add(entry.id);
    if (typeof entry.kind !== 'string' || !TRASH_KINDS.has(entry.kind)) return 'bad trash kind';
    if (typeof entry.deletedAt !== 'number' || !Number.isFinite(entry.deletedAt) || entry.deletedAt < 0) return 'bad trash time';
    if (typeof entry.label !== 'string' || entry.label.length > 400) return 'bad trash label';
    if (!plain(entry.deletedBy) || typeof entry.deletedBy.id !== 'string' || typeof entry.deletedBy.name !== 'string' || entry.deletedBy.name.length > 200) return 'bad trash actor';
    if (!plain(entry.at) || typeof entry.at.index !== 'number' || !Number.isInteger(entry.at.index) || entry.at.index < 0) return 'bad trash position';
    if (entry.at.procId !== undefined && (typeof entry.at.procId !== 'string' || !TOKEN.test(entry.at.procId))) return 'bad trash position';
    if (!plain(entry.item)) return 'bad trash item';
    if (entry.perSample !== undefined && (!Array.isArray(entry.perSample) || entry.perSample.some(x => !plain(x) || typeof x.sampleId !== 'string' || !TOKEN.test(x.sampleId) || !plain(x.step)))) return 'bad trash steps';
    const item = entry.item;
    if (entry.kind !== 'pstep' && item.flow !== undefined) { const bad = flowProblem(item.flow); if (bad) return bad; }
    if (entry.kind === 'procedure' && Array.isArray(item.steps)) {
      for (const step of item.steps) { if (plain(step)) { const bad = taskProblem(step) || stepFieldsProblem(step); if (bad) return bad; } }
    }
    if (entry.kind === 'pstep') { const bad = taskProblem(item) || stepFieldsProblem(item); if (bad) return bad; }
    const valuesBad = (entry.kind === 'sample' && trialValuesProblem(item.steps)) || trialValuesProblem(entry.perSample?.map((x: { step: unknown }) => x.step));
    if (valuesBad) return valuesBad;
  }
  return null;
}

function flowProblems(projects: unknown, depth: number): string | null {
  if (!Array.isArray(projects)) return null;
  if (depth > MAX_DEPTH) return 'too deep';
  for (const project of projects) {
    if (!plain(project)) continue;
    if (project.purpose !== undefined && (typeof project.purpose !== 'string' || project.purpose.length > TASK_LIMITS.purpose)) return 'bad purpose';
    if (Array.isArray(project.samples)) {
      for (const sample of project.samples) {
        if (!plain(sample)) continue;
        const valuesBad = trialValuesProblem(sample.steps);
        if (valuesBad) return valuesBad;
        if (sample.flow === undefined) continue;
        const bad = flowProblem(sample.flow);
        if (bad) return bad;
      }
    }
    if (Array.isArray(project.processes)) {
      for (const process of project.processes) {
        if (plain(process) && Array.isArray(process.steps)) {
          for (const step of process.steps) {
            if (plain(step) && step.color !== undefined && step.color !== '' && !(typeof step.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(step.color))) return 'bad step color';
            if (plain(step)) { const bad = taskProblem(step) || stepFieldsProblem(step); if (bad) return bad; }
          }
        }
        if (plain(process)) {
          if (process.note !== undefined && (typeof process.note !== 'string' || process.note.length > 4000)) return 'bad process note';
          if (process.srcName !== undefined && (typeof process.srcName !== 'string' || process.srcName.length > 200)) return 'bad process source';
        }
        if (!plain(process) || process.flow === undefined) continue;
        const bad = flowProblem(process.flow);
        if (bad) return bad;
      }
    }
    if (Array.isArray(project.flows)) {
      for (const free of project.flows) {
        if (!plain(free) || free.flow === undefined) continue;
        const bad = flowProblem(free.flow);
        if (bad) return bad;
      }
    }
    const trashBad = trashProblem(project.trash);
    if (trashBad) return trashBad;
    const analysisBad = projectAnalysisProblem(project);
    if (analysisBad) return analysisBad;
    const nested = flowProblems(project.children, depth + 1);
    if (nested) return nested;
  }
  return null;
}

export function validateWorkspace(data: unknown): ValidationResult {
  let nodes = 0;
  const walk = (value: unknown, depth: number, key: string): string | null => {
    if (++nodes > MAX_NODES) return 'too large';
    if (depth > MAX_DEPTH) return 'too deep';
    if (Array.isArray(value)) {
      for (const item of value) { const bad = walk(item, depth + 1, key); if (bad) return bad; }
      return null;
    }
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if (k === '__proto__') return 'bad key';
        const bad = walk(v, depth + 1, k);
        if (bad) return bad;
      }
      return null;
    }
    if (ID_KEYS.has(key) || key.endsWith('Id')) {
      if (value === null || value === '' || value === undefined) return null;
      if (typeof value !== 'string' || !TOKEN.test(value)) return `bad ${key}`;
    }
    if (key === 'src' && typeof value === 'string' && value !== '' && !SAFE_SRC.test(value)) return 'bad src';
    return null;
  };
  const reason = walk(data, 0, '') || flowProblems((data as { projects?: unknown } | null)?.projects, 0);
  return reason ? { ok: false, reason } : { ok: true };
}
