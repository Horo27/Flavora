import type { NextFunction, Request, Response } from 'express';
import { formatDateTime } from '../lib/dates.js';
import { AppError, forbidden, unauthorized } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../modules/auth/tokens.js';
import type { Role } from '../generated/prisma/enums.js';

export type AuthUser = { id: string; role: Role; suspendedUntil: Date | null };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

async function resolveUser(req: Request): Promise<AuthUser | undefined> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return undefined;
  const payload = verifyAccessToken(header.slice(7));
  if (!payload) throw unauthorized('Token invalid sau expirat');
  // Citim rolul și suspendarea din DB, ca schimbările făcute de admin să aibă efect imediat.
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, suspendedUntil: true, deletedAt: true },
  });
  if (!user || user.deletedAt) throw unauthorized('Contul nu mai există');
  return { id: user.id, role: user.role, suspendedUntil: user.suspendedUntil };
}

const isSuspended = (u: AuthUser) => !!u.suspendedUntil && u.suspendedUntil > new Date();

/** Atașează req.user dacă există un token valid, fără să ceară autentificare. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  req.user = await resolveUser(req);
  next();
}

/**
 * Cere autentificare. Utilizatorii suspendați (M4) pot citi, dar nu pot face
 * acțiuni care modifică date (POST/PUT/PATCH/DELETE).
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const user = await resolveUser(req);
  if (!user) throw unauthorized();
  if (req.method !== 'GET' && isSuspended(user)) {
    throw new AppError(403, 'SUSPENDED', `Contul tău este suspendat până la ${formatDateTime(user.suspendedUntil!)}. Poți citi, dar nu poți publica sau modifica nimic.`);
  }
  req.user = user;
  next();
}

/**
 * Ca requireAuth, dar lasă și conturile suspendate. Doar pentru ștergerea contului (dreptul la
 * ștergerea datelor, GDPR, U1, nu se suspendă) și pentru marcarea notificărilor ca citite (U15).
 */
export async function requireAuthAllowSuspended(req: Request, _res: Response, next: NextFunction) {
  const user = await resolveUser(req);
  if (!user) throw unauthorized();
  req.user = user;
  next();
}

/** Se folosește după requireAuth: router.post('/x', requireAuth, requireRole('ADMIN'), handler) */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
