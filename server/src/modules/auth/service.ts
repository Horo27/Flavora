import argon2 from 'argon2';
import { conflict, unauthorized } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import type { z } from 'zod';
import type { LoginBody, RegisterBody } from './schemas.js';
import { generateRefreshToken, hashToken, signAccessToken } from './tokens.js';
import { toPrivateUser } from '../users/serializers.js';

type Session = { accessToken: string; refreshToken: string; refreshExpiresAt: Date; user: ReturnType<typeof toPrivateUser> };

async function createSession(user: Parameters<typeof toPrivateUser>[0]): Promise<Session> {
  const refresh = generateRefreshToken();
  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt },
  });
  return {
    accessToken: signAccessToken({ sub: user.id, role: user.role }),
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
    user: toPrivateUser(user),
  };
}

export async function register(input: z.infer<typeof RegisterBody>): Promise<Session> {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: { equals: input.username, mode: 'insensitive' } }] },
    select: { email: true },
  });
  if (existing) {
    throw conflict(existing.email === input.email ? 'Există deja un cont cu acest e-mail' : 'Numele de utilizator este ocupat');
  }
  const user = await prisma.user.create({
    data: {
      email: input.email,
      username: input.username,
      displayName: input.displayName,
      passwordHash: await argon2.hash(input.password),
      birthDate: input.birthDate,
      gdprConsentAt: new Date(),
    },
  });
  return createSession(user);
}

export async function login(input: z.infer<typeof LoginBody>): Promise<Session> {
  const identifier = input.identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: [{ email: identifier }, { username: { equals: input.identifier, mode: 'insensitive' } }],
    },
  });
  // Același mesaj pentru cont inexistent și parolă greșită, ca să nu divulgăm ce conturi există.
  if (!user || !(await argon2.verify(user.passwordHash, input.password))) {
    throw unauthorized('E-mail/utilizator sau parolă greșită');
  }
  return createSession(user);
}

/** Rotație: refresh token-ul folosit este revocat și se emite unul nou. */
export async function refresh(token: string | undefined): Promise<Session> {
  if (!token) throw unauthorized('Sesiune expirată');
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!stored || stored.expiresAt < new Date() || stored.user.deletedAt) throw unauthorized('Sesiune expirată');
  if (stored.revokedAt) {
    // Refolosirea unui token deja rotit poate însemna furt: revocăm toate sesiunile utilizatorului.
    await prisma.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized('Sesiune invalidă');
  }
  await prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
  return createSession(stored.user);
}

export async function logout(token: string | undefined): Promise<void> {
  if (!token) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
