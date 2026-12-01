import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

/** Port for stored uploads. `key` is an opaque name chosen by the caller. */
export interface FileStore {
  put(key: string, content: Buffer): Promise<void>;
  open(key: string): Readable;
  /** Removes a file; a missing file is not an error. */
  remove(key: string): Promise<void>;
}

export class DiskFileStore implements FileStore {
  constructor(private readonly dir: string) {}
  async put(key: string, content: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await writeFile(join(this.dir, key), content, { flag: 'wx', mode: 0o600 });
  }
  open(key: string): Readable { return createReadStream(join(this.dir, key)); }
  async remove(key: string): Promise<void> { await unlink(join(this.dir, key)).catch(() => {}); }
}
