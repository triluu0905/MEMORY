/* No imports, so state.ts can use this without an import cycle. */
/** The server refuses a link to a sample or step that is gone, so drop such links before every save. Called from state.ts. */
export function pruneAnalysisLinks(projects: any[]): void {
  (function walkList(list: any[]) {
    (list || []).forEach((p) => {
      const steps = new Map<string, Set<string>>();
      (p.samples || []).forEach((s: any) =>
        steps.set(s.id, new Set((s.steps || []).map((st: any) => st.id))),
      );
      (p.analyses || []).forEach((a: any) => {
        if (!Array.isArray(a.links)) return;
        const kept = a.links.filter(
          (l: any) => steps.has(l.sid) && (!l.stepId || steps.get(l.sid)!.has(l.stepId)),
        );
        if (kept.length !== a.links.length) a.links = kept;
      });
      walkList(p.children);
    });
  })(projects);
}
