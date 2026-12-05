// Storage for chemical master data. organization_id NULL = shared list (read only here), set = one lab's list.
// Every lab query carries the organization id; the HTTP layer takes it from a slug whose role it already checked.
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { isUnique, withTransaction } from '../db.js';
import { CHEMICAL_LIMITS, type ChemicalInput, type ChemicalPatch } from '../chemical-input.js';

export type ChemicalRow = { id: string; organization_id: string | null; formula: string; name_en: string; cas: string | null; synonyms: string[]; source: string | null; hidden: boolean; updated_at: Date };
export type ChemicalWrite = { status: 'ok'; row: ChemicalRow } | { status: 'duplicate' } | { status: 'limit' } | { status: 'missing' };

const COLUMNS = 'id, organization_id, formula, name_en, cas, synonyms, source, hidden, updated_at';

export interface ChemicalRepository {
  /** What a workspace picker shows: visible shared rows plus the lab's visible rows. Personal workspace: pass null. */
  forWorkspace(organizationId: string | null): Promise<ChemicalRow[]>;
  /** The lab's own rows. Hidden rows only when `withHidden`. */
  forOrg(organizationId: string, withHidden: boolean): Promise<ChemicalRow[]>;
  create(organizationId: string, actorId: string, input: ChemicalInput): Promise<ChemicalWrite>;
  update(organizationId: string, id: string, actorId: string, patch: ChemicalPatch): Promise<ChemicalWrite>;
}

export class PgChemicalRepository implements ChemicalRepository {
  constructor(private readonly pool: pg.Pool) {}

  async forWorkspace(organizationId: string | null): Promise<ChemicalRow[]> {
    const { rows } = await this.pool.query<ChemicalRow>(
      `SELECT ${COLUMNS} FROM chemicals WHERE hidden = false AND (organization_id IS NULL OR organization_id = $1) ORDER BY lower(name_en), lower(formula)`, [organizationId]);
    return rows;
  }

  async forOrg(organizationId: string, withHidden: boolean): Promise<ChemicalRow[]> {
    const { rows } = await this.pool.query<ChemicalRow>(
      `SELECT ${COLUMNS} FROM chemicals WHERE organization_id = $1 AND ($2 OR hidden = false) ORDER BY lower(name_en), lower(formula)`, [organizationId, withHidden]);
    return rows;
  }

  async create(organizationId: string, actorId: string, input: ChemicalInput): Promise<ChemicalWrite> {
    try {
      return await withTransaction(this.pool, async client => {
        // Locking the lab row makes the per-lab limit hold when two admins add at once.
        await client.query('SELECT 1 FROM organizations WHERE id = $1 FOR UPDATE', [organizationId]);
        const count = await client.query<{ n: string }>('SELECT count(*) AS n FROM chemicals WHERE organization_id = $1', [organizationId]);
        if (Number(count.rows[0]!.n) >= CHEMICAL_LIMITS.perLab) return { status: 'limit' } as const;
        const { rows } = await client.query<ChemicalRow>(
          `INSERT INTO chemicals(id, organization_id, formula, name_en, cas, synonyms, created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${COLUMNS}`,
          [randomUUID(), organizationId, input.formula, input.nameEn, input.cas, input.synonyms, actorId]);
        await this.activity(client, organizationId, actorId, 'chemical_added', rows[0]!.id);
        return { status: 'ok', row: rows[0]! } as const;
      });
    } catch (error) { if (isUnique(error)) return { status: 'duplicate' }; throw error; }
  }

  async update(organizationId: string, id: string, actorId: string, patch: ChemicalPatch): Promise<ChemicalWrite> {
    try {
      return await withTransaction(this.pool, async client => {
        // The organization id in the WHERE clause is what keeps one lab away from another lab's rows and from the shared list.
        const { rows } = await client.query<ChemicalRow>(
          `UPDATE chemicals SET formula = COALESCE($3, formula), name_en = COALESCE($4, name_en),
             cas = CASE WHEN $5::boolean THEN $6 ELSE cas END, synonyms = COALESCE($7, synonyms), hidden = COALESCE($8, hidden), updated_at = now()
           WHERE id = $1 AND organization_id = $2 RETURNING ${COLUMNS}`,
          [id, organizationId, patch.formula ?? null, patch.nameEn ?? null, 'cas' in patch, patch.cas ?? null, patch.synonyms ?? null, patch.hidden ?? null]);
        if (!rows[0]) return { status: 'missing' } as const;
        await this.activity(client, organizationId, actorId, patch.hidden === true ? 'chemical_hidden' : 'chemical_updated', id);
        return { status: 'ok', row: rows[0] } as const;
      });
    } catch (error) { if (isUnique(error)) return { status: 'duplicate' }; throw error; }
  }

  private async activity(db: Pick<pg.Pool, 'query'>, organizationId: string, actorId: string, type: string, chemicalId: string): Promise<void> {
    await db.query('INSERT INTO organization_activities(id,organization_id,actor_id,type,detail) VALUES($1,$2,$3,$4,$5::jsonb)', [randomUUID(), organizationId, actorId, type, JSON.stringify({ chemical_id: chemicalId })]);
  }
}
