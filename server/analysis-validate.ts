/** Checks `project.analyses` before a workspace is stored (specs/analysis-results/ACCEPTANCE.md A2 to A5).
 * Only metadata and file references are stored. Spectrum points, peaks and overlays are never stored. */
const TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FILE_SRC = /^\/api\/files\/[A-Za-z0-9_-]{1,64}$/;

export const ANALYSIS_LIMITS = { perProject: 500, short: 300, long: 4000, files: 30, fileName: 255, links: 200 } as const;
export const ANALYSIS_TYPES = new Set(['XRD', 'FTIR', 'SEM', 'TEM', 'EDX', 'Raman', 'UV-Vis', 'TGA', 'BET', 'Khác']);
const KEYS = new Set(['id', 'type', 'other', 'title', 'date', 'by', 'inst', 'params', 'note', 'files', 'links', 'created']);
const SHORT = ['other', 'title', 'by', 'inst'] as const;
const LONG = ['params', 'note'] as const;

function plain(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const token = (value: unknown): value is string => typeof value === 'string' && TOKEN.test(value);

/** Returns a reason when one analysis must be refused, otherwise null. `steps` maps each sample id of the project to its step ids. */
export function analysisProblem(item: unknown, steps: Map<string, Set<string>>): string | null {
  if (!plain(item)) return 'bad analysis';
  for (const key of Object.keys(item)) if (!KEYS.has(key)) return `bad analysis key ${key.slice(0, 20)}`;
  if (!token(item.id)) return 'bad analysis id';
  if (typeof item.type !== 'string' || !ANALYSIS_TYPES.has(item.type)) return 'bad analysis type';
  if (item.date !== undefined && item.date !== '' && !(typeof item.date === 'string' && DATE.test(item.date))) return 'bad analysis date';
  if (item.created !== undefined && !(typeof item.created === 'number' && Number.isFinite(item.created))) return 'bad analysis created';
  for (const key of SHORT) if (item[key] !== undefined && !(typeof item[key] === 'string' && item[key].length <= ANALYSIS_LIMITS.short)) return `bad analysis ${key}`;
  for (const key of LONG) if (item[key] !== undefined && !(typeof item[key] === 'string' && item[key].length <= ANALYSIS_LIMITS.long)) return `bad analysis ${key}`;
  if (item.files !== undefined) {
    if (!Array.isArray(item.files) || item.files.length > ANALYSIS_LIMITS.files) return 'bad analysis files';
    for (const file of item.files) {
      if (!plain(file) || !Object.keys(file).every(key => ['id', 'name', 'size', 'src'].includes(key))) return 'bad analysis file';
      if (!token(file.id)) return 'bad analysis file id';
      if (typeof file.name !== 'string' || file.name.length > ANALYSIS_LIMITS.fileName) return 'bad analysis file name';
      if (file.size !== undefined && !(typeof file.size === 'number' && Number.isFinite(file.size) && file.size >= 0)) return 'bad analysis file size';
      if (file.src !== undefined && file.src !== '' && !(typeof file.src === 'string' && FILE_SRC.test(file.src))) return 'bad analysis file src';
    }
  }
  if (item.links !== undefined) {
    if (!Array.isArray(item.links) || item.links.length > ANALYSIS_LIMITS.links) return 'bad analysis links';
    for (const link of item.links) {
      if (!plain(link) || !Object.keys(link).every(key => key === 'sid' || key === 'stepId')) return 'bad analysis link';
      if (!token(link.sid) || !steps.has(link.sid)) return 'analysis link points to a sample outside this project';
      if (link.stepId !== undefined && link.stepId !== '' && !(token(link.stepId) && steps.get(link.sid)!.has(link.stepId))) return 'analysis link points to a step outside that sample';
    }
  }
  return null;
}

/** Checks the analyses of one project. Returns a reason or null. */
export function projectAnalysisProblem(project: Record<string, unknown>): string | null {
  if (project.analyses === undefined) return null;
  if (!Array.isArray(project.analyses) || project.analyses.length > ANALYSIS_LIMITS.perProject) return 'bad analyses';
  const steps = new Map<string, Set<string>>();
  if (Array.isArray(project.samples)) {
    for (const sample of project.samples) {
      if (!plain(sample) || typeof sample.id !== 'string') continue;
      steps.set(sample.id, new Set(Array.isArray(sample.steps) ? sample.steps.filter(plain).map(step => step.id).filter((id): id is string => typeof id === 'string') : []));
    }
  }
  const seen = new Set<string>();
  for (const item of project.analyses) {
    const bad = analysisProblem(item, steps);
    if (bad) return bad;
    const id = (item as { id: string }).id;
    if (seen.has(id)) return 'duplicate analysis id';
    seen.add(id);
  }
  return null;
}
