import { showRow } from '../core/util';
import { findP } from '../core/tree';
import { go } from '../core/route';
import { grpExpandAll } from './group-collapse';
import { procSelMem } from './process';
import { setSampleMode } from './sample-view';

/** Opens a project on the row of one sample: its procedure, the row table, the cursor in the first field. */
export function openSample(pid: string, sid?: string): void {
  grpExpandAll(pid);
  const sample = sid ? findP(pid)?.samples.find((s) => s.id === sid) : undefined;
  if (sample) {
    procSelMem[pid] = sample.processId;
    setSampleMode(pid, false); // the by-sample view has no row to go to
  }
  go('project', pid, sid ? 'work' : null);
  if (sid) setTimeout(() => showRow(sid), 80);
}
