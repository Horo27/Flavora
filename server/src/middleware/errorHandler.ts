import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError, z } from 'zod';
import { isProd } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import { Prisma } from '../generated/prisma/client.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ruta nu există' } });
};

/** Toate erorile ajung aici și sunt întoarse în formatul { error: { code, message, details? } }. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Date invalide', details: z.flattenError(err).fieldErrors },
    });
    return;
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Imaginea depășește 5 MB' : err.message;
    res.status(400).json({ error: { code: 'UPLOAD_ERROR', message } });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'Valoarea există deja', details: err.meta } });
      return;
    }
    if (err.code === 'P2003' || err.code === 'P2025') {
      res.status(400).json({ error: { code: 'BAD_REFERENCE', message: 'Referință invalidă', details: err.meta } });
      return;
    }
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'BAD_JSON', message: 'JSON invalid' } });
    return;
  }
  console.error(err);
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Eroare internă', details: isProd ? undefined : String(err?.message ?? err) },
  });
};
