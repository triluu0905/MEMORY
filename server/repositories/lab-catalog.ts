// Storage for one lab's catalog and report header. Every query carries the organization id;
// the HTTP layer takes it from a slug or workspace whose access it already checked.
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { isUnique, withTransaction } from '../db.js';
import { nameKey, unitKey } from '../../src/lib/step-fields.js';
import { ANALYSIS_TYPES } from '../analysis-validate.js';
import { CATALOG_LIMITS, type CatalogInput, type ReportHeader } from '../lab-catalog-input.js';

export type CatalogField = { id: string; name: string; unit: string };
export type CatalogType = { id: string; name: string };
export type Catalog = { fields: CatalogField[]; types: CatalogType[]; hiddenBuiltIns: string[]; header: ReportHeader };
export type CatalogWrite = { status: 'ok'; item: CatalogField } | { status: 'duplicate' } | { status: 'limit' } | { status: 'missing' };

const emptyCatalog = (): Catalog => ({ fields: [], types: [], hiddenBuiltIns: [], header: { name: '', parent: '', address: '' } });

export interface LabCatalogRepository {
  /** Personal workspace: pass null and get an empty catalog. */
  get(organizationId: string | null): Promise<Catalog>;
  add(organizationId: string, actorId: string, input: CatalogInput): Promise<CatalogWrite>;
  updateField(organizationId: string, id: string, field: { name: string; unit: string }): Promise<CatalogWrite>;
  remove(organizationId: string, id: string): Promise<boolean>;
  setBuiltInHidden(organizationId: string, actorId: string, name: string, hidden: boolean): Promise<void>;
  setHeader(organizationId: string, header: ReportHeader): Promise<void>;
}

export class PgLabCatalogRepository implements LabCatalogRepository {
  constructor(private readonly pool: pg.Pool) {}

  async get(organizationId: string | null): Promise<Catalog> {
    const catalog = emptyCatalog();
    if (!organizationId) return catalog;
    const [items, header] = await Promise.all([
      this.pool.query<CatalogField & { kind: string; hidden: boolean }>(
        'SELECT id, kind, name, unit, hidden FROM lab_catalog WHERE organization_id = $1 ORDER BY name_key, unit_key', [organizationId]),
      this.pool.query<ReportHeader>(
        'SELECT report_name AS name, report_parent AS parent, report_address AS address FROM organizations WHERE id = $1', [organizationId])
    ]);
    const hidden = new Set<string>();
    for (const { id, kind, name, unit, hidden: isHidden } of items.rows) {
      if (kind === 'field') catalog.fields.push({ id, name, unit });
      else if (isHidden) hidden.add(name);
      else catalog.types.push({ id, name });
    }
    catalog.hiddenBuiltIns = [...ANALYSIS_TYPES].filter(type => hidden.has(type));
    catalog.header = header.rows[0] ?? catalog.header;
    return catalog;
  }

  async add(organizationId: string, actorId: string, input: CatalogInput): Promise<CatalogWrite> {
    const limit = input.kind === 'field' ? CATALOG_LIMITS.fields : CATALOG_LIMITS.types;
    try {
      return await withTransaction(this.pool, async client => {
        // Locking the lab row makes the per-lab limit hold when two admins add at once.
        await client.query('SELECT 1 FROM organizations WHERE id = $1 FOR UPDATE', [organizationId]);
        const count = await client.query<{ n: string }>(
          'SELECT count(*) AS n FROM lab_catalog WHERE organization_id = $1 AND kind = $2 AND hidden = false', [organizationId, input.kind]);
        if (Number(count.rows[0]!.n) >= limit) return { status: 'limit' } as const;
        const { rows } = await client.query<CatalogField>(
          'INSERT INTO lab_catalog(id, organization_id, kind, name, unit, name_key, unit_key, created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, name, unit',
          [randomUUID(), organizationId, input.kind, input.name, input.unit, nameKey(input.name), unitKey(input.unit), actorId]);
        return { status: 'ok', item: rows[0]! } as const;
      });
    } catch (error) { if (isUnique(error)) return { status: 'duplicate' }; throw error; }
  }

  async updateField(organizationId: string, id: string, field: { name: string; unit: string }): Promise<CatalogWrite> {
    try {
      // The organization id in the WHERE clause keeps one lab away from another lab's rows.
      const { rows } = await this.pool.query<CatalogField>(
        `UPDATE lab_catalog SET name = $3, unit = $4, name_key = $5, unit_key = $6
         WHERE id = $1 AND organization_id = $2 AND kind = 'field' RETURNING id, name, unit`,
        [id, organizationId, field.name, field.unit, nameKey(field.name), unitKey(field.unit)]);
      return rows[0] ? { status: 'ok', item: rows[0] } : { status: 'missing' };
    } catch (error) { if (isUnique(error)) return { status: 'duplicate' }; throw error; }
  }

  async remove(organizationId: string, id: string): Promise<boolean> {
    const result = await this.pool.query('DELETE FROM lab_catalog WHERE id = $1 AND organization_id = $2 AND hidden = false', [id, organizationId]);
    return !!result.rowCount;
  }

  async setBuiltInHidden(organizationId: string, actorId: string, name: string, hidden: boolean): Promise<void> {
    if (!hidden) {
      await this.pool.query("DELETE FROM lab_catalog WHERE organization_id = $1 AND kind = 'analysis_type' AND name_key = $2 AND hidden", [organizationId, nameKey(name)]);
      return;
    }
    await this.pool.query(
      `INSERT INTO lab_catalog(id, organization_id, kind, name, name_key, hidden, created_by) VALUES($1,$2,'analysis_type',$3,$4,true,$5)
       ON CONFLICT (organization_id, kind, name_key, unit_key) DO NOTHING`,
      [randomUUID(), organizationId, name, nameKey(name), actorId]);
  }

  async setHeader(organizationId: string, header: ReportHeader): Promise<void> {
    await this.pool.query('UPDATE organizations SET report_name = $2, report_parent = $3, report_address = $4 WHERE id = $1',
      [organizationId, header.name, header.parent, header.address]);
  }
}
