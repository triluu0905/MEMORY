import type pg from 'pg';

export type AttachmentRow = { id: string; name: string; mime: string; size_bytes: number; stored_name: string };

/** File metadata. The bytes live in a FileStore. */
export interface AttachmentRepository {
  usedBytes(ownerId: string): Promise<number>;
  add(file: { id: string; ownerId: string; name: string; mime: string; size: number; storedName: string }): Promise<void>;
  find(id: string, ownerId: string): Promise<AttachmentRow | null>;
  /** Returns the stored name of the deleted row, or null when it does not exist. */
  remove(id: string, ownerId: string): Promise<string | null>;
}

export class PgAttachmentRepository implements AttachmentRepository {
  constructor(private readonly pool: pg.Pool) {}
  async usedBytes(ownerId: string): Promise<number> {
    const { rows } = await this.pool.query('SELECT coalesce(sum(size_bytes),0)::bigint AS used FROM attachments WHERE user_id=$1', [ownerId]);
    return Number(rows[0].used);
  }
  async add(file: { id: string; ownerId: string; name: string; mime: string; size: number; storedName: string }): Promise<void> {
    await this.pool.query('INSERT INTO attachments(id,user_id,name,mime,size_bytes,stored_name) VALUES($1,$2,$3,$4,$5,$6)', [file.id, file.ownerId, file.name, file.mime, file.size, file.storedName]);
  }
  async find(id: string, ownerId: string): Promise<AttachmentRow | null> {
    return (await this.pool.query<AttachmentRow>('SELECT * FROM attachments WHERE id=$1 AND user_id=$2', [id, ownerId])).rows[0] ?? null;
  }
  async remove(id: string, ownerId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ stored_name: string }>('DELETE FROM attachments WHERE id=$1 AND user_id=$2 RETURNING stored_name', [id, ownerId]);
    return rows[0]?.stored_name ?? null;
  }
}
