export type StoredFile = { url: string; storageId: string };

/** Abstracție peste stocarea imaginilor: Cloudinary în producție, disc local în dezvoltare. */
export interface StorageProvider {
  save(file: { buffer: Buffer; mimetype: string }, folder: string): Promise<StoredFile>;
  remove(storageId: string): Promise<void>;
}
