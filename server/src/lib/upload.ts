import multer from 'multer';
import { badRequest } from './errors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

/** Multer în memorie: fișierul ajunge direct la StorageProvider. */
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.includes(file.mimetype)) return cb(badRequest('Sunt acceptate doar imagini JPEG, PNG sau WEBP'));
    cb(null, true);
  },
});

/** Verifică semnătura binară a fișierului, nu doar tipul MIME declarat de client (Q7). */
export function assertImageSignature(buffer: Buffer, mimetype: string): void {
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  const ok =
    (mimetype === 'image/jpeg' && isJpeg) || (mimetype === 'image/png' && isPng) || (mimetype === 'image/webp' && isWebp);
  if (!ok) throw badRequest('Fișierul nu este o imagine validă');
}
