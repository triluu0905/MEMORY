// Which units are used with each shared-list chemical (D-41). Aggregate only: the output holds chemical key, unit,
// counts and the number of distinct workspaces. No user, lab, workspace or project identifier, no free-text names.
// Rows seen in fewer than MIN_LABS workspaces are dropped, so no single lab can be read out of the result.
// Run by hand after the owner approved D-41: MEMORY_D41_APPROVED=1 npm run stats:chemical-units -- out.json
import { writeFile } from 'node:fs/promises';
import pg from 'pg';
import { flattenProjects } from './project-tree.js';

export const MIN_LABS = 5;
export interface UnitStat { masterId: string; unit: string; uses: number; labs: number; }
export interface Space { id: string; projects: unknown; }

const unitOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim().slice(0, 20) : '');

/** Count (masterId, unit) pairs over workspaces. Only chemicals picked from the master list (masterId) are counted. */
export function countUnits(spaces: Space[], minLabs = MIN_LABS): UnitStat[] {
  const map = new Map<string, { masterId: string; unit: string; uses: number; labs: Set<string> }>();
  for (const space of spaces) {
    for (const project of flattenProjects(space.projects)) {
      const samples = Array.isArray(project.own.samples) ? project.own.samples : [];
      for (const sample of samples as Array<{ steps?: unknown }>) {
        for (const step of Array.isArray(sample?.steps) ? (sample.steps as Array<{ chems?: unknown }>) : []) {
          for (const chem of Array.isArray(step?.chems) ? (step.chems as Array<{ masterId?: unknown; unit?: unknown }>) : []) {
            const masterId = typeof chem?.masterId === 'string' ? chem.masterId : '';
            const unit = unitOf(chem?.unit);
            if (!masterId || !unit) continue;
            const key = masterId + '\u0000' + unit;
            const row = map.get(key) ?? { masterId, unit, uses: 0, labs: new Set<string>() };
            row.uses++; row.labs.add(space.id);
            map.set(key, row);
          }
        }
      }
    }
  }
  return [...map.values()].filter(r => r.labs.size >= minLabs)
    .map(r => ({ masterId: r.masterId, unit: r.unit, uses: r.uses, labs: r.labs.size }))
    .sort((a, b) => a.masterId.localeCompare(b.masterId) || b.uses - a.uses || a.unit.localeCompare(b.unit));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  if (process.env.MEMORY_D41_APPROVED !== '1') { console.error('Refused: D-41 (cross-workspace unit statistics) is not approved. See Memory Decision Log.'); process.exit(2); }
  const out = process.argv[2];
  if (!out) { console.error('Usage: npm run stats:chemical-units -- <out.json>'); process.exit(2); }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  pool.query('SELECT workspace_id AS id, jsonb_agg(data) AS projects FROM projects GROUP BY workspace_id')
    .then(async ({ rows }) => { const stats = countUnits(rows); await writeFile(out, JSON.stringify({ minLabs: MIN_LABS, rows: stats }, null, 1)); console.log(`wrote ${stats.length} rows to ${out}`); return pool.end(); })
    .catch(error => { console.error(error); process.exit(1); });
}
