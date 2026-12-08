import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import type { StorageProvider, StoredFile } from './types.js';

/** Încarcă imaginile pe Cloudinary, redimensionate și comprimate la încărcare (CD3, Q6). */
export class CloudinaryStorage implements StorageProvider {
  constructor(opts: { cloudName: string; apiKey: string; apiSecret: string }) {
    cloudinary.config({
      cloud_name: opts.cloudName,
      api_key: opts.apiKey,
      api_secret: opts.apiSecret,
      secure: true,
    });
  }

  save(file: { buffer: Buffer; mimetype: string }, folder: string): Promise<StoredFile> {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `flavora/${folder}`,
          resource_type: 'image',
          transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
        },
        (err, result?: UploadApiResponse) => {
          if (err || !result) return reject(err ?? new Error('Încărcarea pe Cloudinary a eșuat'));
          resolve({ url: result.secure_url, storageId: result.public_id });
        },
      );
      stream.end(file.buffer);
    });
  }

  async remove(storageId: string): Promise<void> {
    await cloudinary.uploader.destroy(storageId);
  }
}
