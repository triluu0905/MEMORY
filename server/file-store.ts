import { mkdir, open, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

/** Port for stored uploads. `key` is an opaque name chosen by the caller. */
export interface FileStore {
  put(key: string, content: Buffer): Promise<void>;
  /** Opens a stored file for reading, or null when it is missing. Never throws for a missing file. */
  open(key: string): Promise<Readable | null>;
  /** Removes a file; a missing file is not an error. */
  remove(key: string): Promise<void>;
}

export class DiskFileStore implements FileStore {
  constructor(private readonly dir: string) {}
  async put(key: string, content: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await writeFile(join(this.dir, key), content, { flag: 'wx', mode: 0o600 });
  }
  async open(key: string): Promise<Readable | null> {
    // Open first, so a missing file is known before any reply is sent. The row in the database can outlive the file (a database-only restore, a wrong UPLOAD_DIR).
    try { return (await open(join(this.dir, key), 'r')).createReadStream(); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  }
  async remove(key: string): Promise<void> { await unlink(join(this.dir, key)).catch(() => {}); }
}
