import { randomUUID } from 'node:crypto';
import type pg from 'pg';

/** Write one line of a lab's activity log. Pass the transaction's client so the line is saved with the change. `actorId` is null for background jobs. */
export async function recordActivity(db: Pick<pg.Pool, 'query'>, orgId: string, actorId: string | null, type: string, detail: Record<string, unknown> = {}): Promise<void> {
  await db.query('INSERT INTO organization_activities(id,organization_id,actor_id,type,detail) VALUES($1,$2,$3,$4,$5::jsonb)', [randomUUID(), orgId, actorId, type, JSON.stringify(detail)]);
}
