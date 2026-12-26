// Pure conversion between one workspace document and one row per project and chart (D-70, specs/project-rows/TECH.md).
import { canonicalHash, flattenProjects, projectHash } from './project-tree.js';

type Json = Record<string, unknown>;
export interface ProjectRow { id: string; parentId: string | null; position: number; data: Json; hash: string; }
export interface ChartRow { id: string; projectId: string | null; position: number; data: Json; hash: string; }
export interface WorkspaceRows { rest: Json; projects: ProjectRow[]; charts: ChartRow[]; }
export interface SplitResult extends WorkspaceRows {
  /** Reasons the document must not be split: a row would be lost or ambiguous. */
  problems: string[];
  /** Charts whose project was deleted. Normal: the app shows them as unattached. */
  detachedCharts: string[];
}

const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const idOf = (item: unknown): string | null => (isObject(item) && typeof item.id === 'string' && item.id !== '' ? item.id : null);

/** Position of every project among its siblings. Also reports what flattenProjects would silently skip. */
function walk(list: unknown, where: string, problems: string[], positions: Map<string, number>): void {
  if (list === undefined) return;
  if (!Array.isArray(list)) { problems.push(`${where} không phải danh sách`); return; }
  list.forEach((item, index) => {
    const id = idOf(item);
    const place = `${where}[${index}]`;
    if (id === null) { problems.push(`dự án thiếu id: ${place}`); return; }
    if (positions.has(id)) problems.push(`dự án trùng id "${id}": ${place}`);
    positions.set(id, index);
    walk((item as Json).children, `${place}.children`, problems, positions);
  });
}

/** What would be lost or ambiguous as rows, and where every project stands among its siblings. */
function survey(document: Json): { problems: string[]; positions: Map<string, number> } {
  const problems: string[] = [], positions = new Map<string, number>(), chartIds = new Set<string>();
  walk(document.projects, 'projects', problems, positions);
  const { charts } = document;
  if (charts !== undefined && !Array.isArray(charts)) problems.push('charts không phải danh sách');
  for (const [index, chart] of (Array.isArray(charts) ? charts : []).entries()) {
    const id = idOf(chart);
    if (id === null) { problems.push(`biểu đồ thiếu id: charts[${index}]`); continue; }
    if (chartIds.has(id)) problems.push(`biểu đồ trùng id "${id}": charts[${index}]`);
    chartIds.add(id);
  }
  return { problems, positions };
}
/** Reasons a document cannot be stored as rows. Empty when it can. */
export const workspaceProblems = (document: unknown): string[] => (isObject(document) ? survey(document).problems : ['tài liệu không phải một đối tượng']);

export function splitWorkspace(document: unknown): SplitResult {
  const result: SplitResult = { rest: {}, projects: [], charts: [], problems: [], detachedCharts: [] };
  if (!isObject(document)) { result.problems.push('tài liệu không phải một đối tượng'); return result; }
  const { projects, charts, ...rest } = document;
  result.rest = rest;
  const { problems, positions } = survey(document);
  result.problems = problems;
  for (const [index, chart] of (Array.isArray(charts) ? charts : []).entries()) {
    const id = idOf(chart);
    if (id === null) continue;
    const wanted = typeof chart.project === 'string' && chart.project !== '' ? chart.project : null;
    const projectId = wanted !== null && positions.has(wanted) ? wanted : null;
    if (wanted !== null && projectId === null) result.detachedCharts.push(id);
    result.charts.push({ id, projectId, position: index, data: chart, hash: canonicalHash(chart) });
  }
  if (result.problems.length) return result;
  result.projects = flattenProjects(projects).map(project => ({
    id: project.id, parentId: project.parentId, position: positions.get(project.id) as number, data: project.own, hash: projectHash(project),
  }));
  return result;
}

/** The document the browser knows. Every project gets a `children` list, and `projects` and `charts` are always present. */
export function assembleWorkspace({ rest, projects, charts }: {
  rest: Json; projects: Omit<ProjectRow, 'hash'>[]; charts: Omit<ChartRow, 'hash' | 'projectId'>[];
}): Json {
  const byParent = new Map<string | null, Omit<ProjectRow, 'hash'>[]>();
  for (const row of [...projects].sort((a, b) => a.position - b.position)) {
    const siblings = byParent.get(row.parentId);
    if (siblings) siblings.push(row); else byParent.set(row.parentId, [row]);
  }
  let placed = 0;
  const build = (parentId: string | null): Json[] => (byParent.get(parentId) ?? []).map(row => {
    placed += 1;
    return { ...row.data, children: build(row.id) };
  });
  const tree = build(null);
  // A missing parent or a loop would drop projects without a trace.
  if (placed !== projects.length) throw new Error(`${projects.length - placed} dự án không nối được về gốc`);
  return { ...rest, projects: tree, charts: [...charts].sort((a, b) => a.position - b.position).map(chart => chart.data) };
}
