import type { Project } from '../../lib/workspace-types';
import { grpSet } from './project';

/** Open or close every step group of a project's sample table. */
export function grpExpandAll(pid: string) {
  grpSet(pid, []);
}
export function grpAllKeys(p: Project): number[] {
  var out: number[] = [];
  p.processes.forEach(function (pr, pi) {
    var mx = 0;
    p.samples.forEach(function (x) {
      if (x.processId === pr.id) mx = Math.max(mx, x.steps.length);
    });
    for (var g = 0; g < mx; g++) out.push(pi * 1000 + g);
  });
  return out;
}
export function grpCollapseAll(p: Project) {
  grpSet(p.id, grpAllKeys(p));
}
