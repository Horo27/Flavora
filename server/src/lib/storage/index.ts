import path from 'node:path';
import { env } from '../../config/env.js';
import { CloudinaryStorage } from './cloudinary.js';
import { LocalStorage } from './local.js';
import type { StorageProvider } from './types.js';

export type { StorageProvider, StoredFile } from './types.js';

export const UPLOADS_DIR = path.resolve(process.cwd(), env.NODE_ENV === 'test' ? 'uploads-test' : 'uploads');

function createStorage(): StorageProvider {
  if (env.STORAGE_DRIVER === 'cloudinary') {
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
      throw new Error('STORAGE_DRIVER=cloudinary necesită CLOUDINARY_CLOUD_NAME, _API_KEY și _API_SECRET');
    }
    return new CloudinaryStorage({
      cloudName: CLOUDINARY_CLOUD_NAME,
      apiKey: CLOUDINARY_API_KEY,
      apiSecret: CLOUDINARY_API_SECRET,
    });
  }
  return new LocalStorage(UPLOADS_DIR, env.PUBLIC_BASE_URL);
}

export const storage = createStorage();
