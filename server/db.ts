import type pg from 'pg';

export async function withTransaction<T>(pool: pg.Pool, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); throw error; }
  finally { client.release(); }
}
/** A row points at something that no longer exists, such as a project deleted a moment ago. */
export const isMissingReference = (error: unknown) => (error as { code?: string }).code === '23503';
export const isUnique = (error: unknown) => (error as { code?: string }).code === '23505';
