/** Analysis results: data helpers shared by the list, the detail page and the step button.
 * A result lives in `project.analyses`. It holds only measurement details and references to the original files. */
import { STORE } from '../core/state';
import { all, pathOf } from '../core/tree';
import { esc, today, uid } from '../core/util';
import { paCanEdit, paVisible } from '../../access/project-access-ui';
import { isPresent } from '../../lib/trial-progress';

export const ANALYSIS_TYPES = [
  'XRD',
  'FTIR',
  'SEM',
  'TEM',
  'EDX',
  'Raman',
  'UV-Vis',
  'TGA',
  'BET',
  'Khác',
];
export type AnalysisFile = { id: string; name: string; size: number };
export type AnalysisLink = { sid: string; stepId?: string };
export type Analysis = {
  id: string;
  type: string;
  other?: string;
  title: string;
  date: string;
  by: string;
  inst: string;
  params: string;
  note: string;
  files: AnalysisFile[];
  links: AnalysisLink[];
  created: number;
};
export type Entry = { a: Analysis; p: any };

const GUESS: Array<[RegExp, string]> = [
  [/xrd|xrdml/i, 'XRD'],
  [/ftir|ir\b/i, 'FTIR'],
  [/sem/i, 'SEM'],
  [/tem/i, 'TEM'],
  [/edx|eds/i, 'EDX'],
  [/raman/i, 'Raman'],
  [/uv|vis/i, 'UV-Vis'],
  [/tga/i, 'TGA'],
  [/bet/i, 'BET'],
];
export function guessType(name: string): string {
  for (const [pattern, type] of GUESS) if (pattern.test(name)) return type;
  return 'Khác';
}
export const baseName = (name: string) => name.replace(/\.[^.]+$/, '');
export const isImage = (name: string) => /\.(png|jpe?g|gif|webp)$/i.test(name);
export function fileUrl(id: string, view = false): string {
  const url = STORE.url(id);
  return view ? url + (url.includes('?') ? '&' : '?') + 'view=1' : url;
}
export function sizeText(bytes: number): string {
  return bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + ' MB'
    : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

/** Can the current user change this project? Viewers, other people's read-only projects and archived projects are read-only. */
export function canEditAnalysis(p: any): boolean {
  return !!p && STORE.role !== 'viewer' && !p.archived && paCanEdit(p.id);
}
export function entries(): Entry[] {
  const out: Entry[] = [];
  all().forEach((p) => {
    if (paVisible(p.id)) (p.analyses || []).forEach((a: Analysis) => out.push({ a, p }));
  });
  return out.sort(
    (x, y) =>
      (y.a.created || 0) - (x.a.created || 0) || (y.a.date || '').localeCompare(x.a.date || ''),
  );
}
export function findAnalysis(id: string | null): Entry | null {
  return entries().find((e) => e.a.id === id) || null;
}
export function typeLabel(a: Analysis): string {
  return a.type === 'Khác' && a.other ? a.other : a.type;
}
export function newAnalysis(p: any, init: Partial<Analysis>): Analysis {
  const a: Analysis = {
    id: uid() + uid(),
    type: 'Khác',
    title: '',
    date: today(0),
    by: '',
    inst: '',
    params: '',
    note: '',
    files: [],
    links: [],
    created: Date.now(),
    ...init,
  };
  (p.analyses = p.analyses || []).push(a);
  return a;
}

export function findSampleOf(sid: string): { p: any; s: any } | null {
  for (const p of all()) {
    const s = (p.samples || []).find((x: any) => x.id === sid);
    if (s) return { p, s };
  }
  return null;
}
export const procOf = (p: any, sample: any) =>
  (p.processes || []).find((x: any) => x.id === sample.processId) || null;
/** "Bước 2" or "Bước 2 · Nung" when the process names the step. */
export function stepName(p: any, sample: any, index: number): string {
  const title = ((procOf(p, sample) || {}).steps || [])[index]?.title;
  return 'Bước ' + (index + 1) + (title ? ' · ' + title : '');
}
/** Sample list grouped by process, because one project can hold several processes and each sample belongs to one. */
export function sampleOptionsHtml(p: any, sid?: string): string {
  const one = (s: any) =>
    '<option value="' +
    esc(s.id) +
    '"' +
    (s.id === sid ? ' selected' : '') +
    '>' +
    esc(s.code) +
    '</option>';
  const procs = p.processes || [];
  if (procs.length < 2) return (p.samples || []).map(one).join('');
  return procs
    .map((pr: any) => {
      const list = (p.samples || []).filter((s: any) => s.processId === pr.id);
      return list.length
        ? '<optgroup label="' + esc(pr.name) + '">' + list.map(one).join('') + '</optgroup>'
        : '';
    })
    .join('');
}
/** The sample that sampleOptionsHtml lists first. */
export function firstSample(p: any): any {
  const procs = p.processes || [];
  if (procs.length < 2) return (p.samples || [])[0];
  for (const pr of procs) {
    const s = (p.samples || []).find((x: any) => x.processId === pr.id);
    if (s) return s;
  }
  return undefined;
}
export function stepOptionsHtml(p: any, sample: any): string {
  return (
    '<option value="" selected>Cả mẫu</option>' +
    ((sample && sample.steps) || [])
      .map((st: any, i: number) =>
        !isPresent(st)
          ? ''
          : '<option value="' + esc(st.id) + '">' + esc(stepName(p, sample, i)) + '</option>',
      )
      .join('')
  );
}

/** Process, sample and step names for a link, for display. */
export function linkText(p: any, link: AnalysisLink): string {
  const sample = (p.samples || []).find((s: any) => s.id === link.sid);
  if (!sample) return '';
  const index = link.stepId ? sample.steps.findIndex((st: any) => st.id === link.stepId) : -1;
  const proc = (p.processes || []).length > 1 ? (procOf(p, sample) || {}).name : '';
  return (
    (proc ? proc + ' · ' : '') +
    sample.code +
    (index > -1 ? ' · ' + stepName(p, sample, index) : '')
  );
}
export function projectPath(p: any): string {
  return pathOf(p.id)
    .map((x: any) => x.name)
    .join(' / ');
}
