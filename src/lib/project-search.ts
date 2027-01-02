/** What the top bar looks for in a workspace. Pure, so it also reads stored data that was never normalized. */
import type { Project, Sample } from './workspace-types.js';

/** One row in the search popup: kind, title, subtitle, project id, optional sample id. */
export type SearchHit = { ty: string; t: string; s: string; p: string; sid?: string };

/** P1, P1a…: the place of a project in the tree. */
export function projectCode(projects: Project[], id: string): string {
  const find = (list: Project[], head: string, depth: number): string => {
    for (const [i, p] of (list ?? []).entries()) {
      const code = head + (depth === 0 ? i + 1 : String.fromCharCode(97 + i));
      if (p.id === id) return code;
      const below = find(p.children, code, depth + 1);
      if (below) return below;
    }
    return '';
  };
  return find(projects, 'P', 0) || 'P';
}

/** The last yield written in any step of the sample, or null. */
export function finalYield(s: Sample): number | null {
  for (let i = (s.steps?.length ?? 0) - 1; i >= 0; i--) {
    const y = parseFloat(String(s.steps[i]!.res?.yield).replace(',', '.'));
    if (Number.isFinite(y)) return y;
  }
  return null;
}

export function searchProjects(projects: Project[], query: string, limit = 12): SearchHit[] {
  const q = query.trim().toLowerCase();
  const hits: SearchHit[] = [];
  if (!q) return hits;
  const has = (text: unknown) =>
    String(text ?? '')
      .toLowerCase()
      .includes(q);
  const visit = (p: Project) => {
    if (has(p.name)) hits.push({ ty: 'Dự án', t: p.name, s: projectCode(projects, p.id), p: p.id });
    for (const s of p.samples ?? []) {
      if (has(s.code)) hits.push({ ty: 'Mẫu', t: s.code, s: p.name, p: p.id, sid: s.id });
      (s.steps ?? []).forEach((st, i) => {
        for (const c of st.chems ?? [])
          if (has(c.name))
            hits.push({
              ty: 'Hóa chất',
              t: c.name,
              s: p.name + ' · ' + s.code + ' / bước ' + (i + 1),
              p: p.id,
              sid: s.id,
            });
        if (has((st.note ?? '') + ' ' + (st.procText ?? '')))
          hits.push({
            ty: 'Ghi chú',
            t: (st.note || st.procText || '').slice(0, 60),
            s: p.name + ' · ' + s.code,
            p: p.id,
            sid: s.id,
          });
      });
    }
    (p.children ?? []).forEach(visit);
  };
  (projects ?? []).forEach(visit);
  return hits.slice(0, limit);
}

/** Samples of these projects that used a chemical and have no yield yet: how many, and the first one. */
export function samplesWithoutYield(projects: Project[]): {
  count: number;
  first: { p: Project; s: Sample } | null;
} {
  let count = 0;
  let first: { p: Project; s: Sample } | null = null;
  for (const p of projects)
    for (const s of p.samples ?? [])
      if (finalYield(s) == null && (s.steps ?? []).some((x) => x.chems?.length)) {
        count++;
        first ??= { p, s };
      }
  return { count, first };
}
