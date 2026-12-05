// Load the shared chemical list (server/data/chemicals-shared.json) into `chemicals` rows with organization_id NULL.
// Idempotent: upsert by seed_key, rows already equal are left alone, rows missing from the file are never deleted
// (trials may point at them by masterId). Run at server start after schema.sql, or by hand: npm run seed:chemicals.
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { CHEMICAL_LIMITS } from './chemical-input.js';

export interface SeedRow { seedKey: string; formula: string; nameEn: string; cas: string | null; synonyms: string[]; }
export interface SeedResult { total: number; inserted: number; updated: number; unchanged: number; }

const CAS = /^[0-9]{2,7}-[0-9]{2}-[0-9]$/;
const KEY = /^[a-z0-9][a-z0-9-]{0,79}$/;

/** Check the CAS check digit: sum of digits weighted 1, 2, 3 from the right (excluding the check digit) mod 10. */
export function casChecksumOk(cas: string): boolean {
  const digits = cas.replace(/-/g, '');
  const body = digits.slice(0, -1).split('').reverse();
  return body.reduce((sum, d, i) => sum + (i + 1) * Number(d), 0) % 10 === Number(digits.slice(-1));
}

/** Parse and validate the seed file. Throws with the first problems found, so a bad edit never reaches the database. */
export function parseSeedFile(text: string): { source: string; rows: SeedRow[] } {
  const raw = JSON.parse(text) as { source?: unknown; columns?: unknown; rows?: unknown };
  if (typeof raw.source !== 'string' || !raw.source) throw new Error('seed file: source is missing');
  if (JSON.stringify(raw.columns) !== JSON.stringify(['seedKey', 'formula', 'nameEn', 'cas', 'synonyms'])) throw new Error('seed file: columns changed');
  if (!Array.isArray(raw.rows)) throw new Error('seed file: rows is not a list');
  const problems: string[] = [];
  const keys = new Set<string>();
  const pairs = new Set<string>();
  const rows: SeedRow[] = [];
  raw.rows.forEach((r, i) => {
    const [seedKey, formula, nameEn, cas, synonyms] = r as [unknown, unknown, unknown, unknown, unknown];
    const at = `row ${i + 1}`;
    if (typeof seedKey !== 'string' || !KEY.test(seedKey)) return void problems.push(`${at}: bad seedKey`);
    if (keys.has(seedKey)) problems.push(`${at}: duplicate seedKey ${seedKey}`);
    keys.add(seedKey);
    if (typeof formula !== 'string' || !formula.trim() || formula.length > CHEMICAL_LIMITS.formulaMax) problems.push(`${seedKey}: bad formula`);
    if (typeof nameEn !== 'string' || !nameEn.trim() || nameEn.length > CHEMICAL_LIMITS.nameMax) problems.push(`${seedKey}: bad name`);
    if (cas !== '' && cas !== null && (typeof cas !== 'string' || !CAS.test(cas) || !casChecksumOk(cas))) problems.push(`${seedKey}: bad CAS ${String(cas)}`);
    if (!Array.isArray(synonyms) || synonyms.length > CHEMICAL_LIMITS.synonymsMax || synonyms.some(s => typeof s !== 'string' || !s.trim())) problems.push(`${seedKey}: bad synonyms`);
    if (typeof formula !== 'string' || typeof nameEn !== 'string') return;
    const pair = `${formula.toLowerCase()}|${nameEn.toLowerCase()}`;
    if (pairs.has(pair)) problems.push(`${seedKey}: duplicate formula and name`);
    pairs.add(pair);
    rows.push({ seedKey, formula: formula.trim(), nameEn: nameEn.trim(), cas: (cas as string) || null, synonyms: (synonyms as string[]) ?? [] });
  });
  if (problems.length) throw new Error(`seed file invalid (${problems.length}): ${problems.slice(0, 10).join('; ')}`);
  return { source: raw.source, rows };
}

export async function seedSharedChemicals(pool: Pool, file: string): Promise<SeedResult> {
  const { source, rows } = parseSeedFile(await readFile(file, 'utf8'));
  const result: SeedResult = { total: rows.length, inserted: 0, updated: 0, unchanged: 0 };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      const found = await client.query(
        'SELECT formula, name_en, cas, synonyms, source, hidden FROM chemicals WHERE organization_id IS NULL AND seed_key = $1', [r.seedKey]);
      const cur = found.rows[0];
      if (!cur) {
        await client.query(
          'INSERT INTO chemicals(id, organization_id, formula, name_en, cas, synonyms, source, seed_key) VALUES($1, NULL, $2, $3, $4, $5, $6, $7)',
          [randomUUID(), r.formula, r.nameEn, r.cas, r.synonyms, source, r.seedKey]);
        result.inserted++;
      } else if (cur.formula === r.formula && cur.name_en === r.nameEn && cur.cas === r.cas && cur.source === source
        && JSON.stringify(cur.synonyms) === JSON.stringify(r.synonyms)) {
        result.unchanged++;
      } else {
        await client.query(
          'UPDATE chemicals SET formula=$2, name_en=$3, cas=$4, synonyms=$5, source=$6, updated_at=now() WHERE organization_id IS NULL AND seed_key=$1',
          [r.seedKey, r.formula, r.nameEn, r.cas, r.synonyms, source]);
        result.updated++;
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally { client.release(); }
  return result;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  seedSharedChemicals(pool, new URL('../../server/data/chemicals-shared.json', import.meta.url).pathname)
    .then(result => { console.log(JSON.stringify(result)); return pool.end(); }).catch(error => { console.error(error); process.exit(1); });
}
