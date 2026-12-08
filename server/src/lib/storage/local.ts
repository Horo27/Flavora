import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { StorageProvider, StoredFile } from './types.js';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Salvează fișierele în server/uploads și le servește la /uploads (doar pentru dezvoltare). */
export class LocalStorage implements StorageProvider {
  constructor(
    private readonly rootDir: string,
    private readonly publicBaseUrl: string,
  ) {}

  async save(file: { buffer: Buffer; mimetype: string }, folder: string): Promise<StoredFile> {
    const storageId = `${folder}/${randomUUID()}.${EXT[file.mimetype] ?? 'bin'}`;
    const target = path.join(this.rootDir, storageId);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.buffer);
    return { storageId, url: `${this.publicBaseUrl}/uploads/${storageId}` };
  }

  async remove(storageId: string): Promise<void> {
    const target = path.resolve(this.rootDir, storageId);
    if (!target.startsWith(path.resolve(this.rootDir))) return;
    await rm(target, { force: true });
  }
}
