// Workspace slugs (/<business-slug>/<workspace-slug>). A slug is unique inside one business and never changes on rename.
import type { Pool } from 'pg';

const RESERVED = new Set(['members', 'settings', 'new', 'me', 'api', 'assets']);

/** "Phòng Lab 1" becomes "phong-lab-1". Vietnamese accents are removed. Always 3 to 40 characters, lowercase a-z, 0-9 and "-". */
export function slugifyName(name: string): string {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36).replace(/-+$/, '');
  const padded = base.length >= 3 ? base : `${base || 'workspace'}-ws`.slice(0, 36);
  return RESERVED.has(padded) ? `${padded}-ws` : padded;
}

/** Return `base`, or `base-2`, `base-3`, ... until it is not in `taken`. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) { const candidate = `${base.slice(0, 36 - String(n).length - 1)}-${n}`; if (!taken.has(candidate)) return candidate; }
}

type Query = Pick<Pool, 'query'>;

/** Slug for a new workspace of `orgId`. Call inside the same transaction that inserts the row. */
export async function newWorkspaceSlug(client: Query, orgId: string, name: string): Promise<string> {
  const { rows } = await client.query('SELECT slug FROM workspace_registry WHERE organization_id=$1 AND slug IS NOT NULL', [orgId]);
  return uniqueSlug(slugifyName(name), new Set(rows.map(row => row.slug as string)));
}

/** Fill slug for rows created before the column existed. Safe to run on every start; touches only rows with slug IS NULL. */
export async function backfillWorkspaceSlugs(pool: Pool): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query("SELECT id,organization_id,name,slug FROM workspace_registry WHERE kind='business' ORDER BY created_at,id FOR UPDATE");
    const taken = new Map<string, Set<string>>();
    for (const row of rows) if (row.slug) (taken.get(row.organization_id) ?? taken.set(row.organization_id, new Set()).get(row.organization_id)!).add(row.slug);
    let filled = 0;
    for (const row of rows.filter(item => !item.slug)) {
      const used = taken.get(row.organization_id) ?? taken.set(row.organization_id, new Set()).get(row.organization_id)!;
      const slug = uniqueSlug(slugifyName(row.name), used);
      used.add(slug);
      await client.query('UPDATE workspace_registry SET slug=$2 WHERE id=$1 AND slug IS NULL', [row.id, slug]);
      filled++;
    }
    await client.query('COMMIT');
    return filled;
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
