import { randomBytes, randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import type { z } from 'zod';
import { conflict, notFound, unauthorized } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { storage } from '../../lib/storage/index.js';
import type { ChangePasswordBody, UpdateProfileBody } from './schemas.js';

export async function updateProfile(userId: string, input: z.infer<typeof UpdateProfileBody>) {
  if (input.username) {
    const taken = await prisma.user.findFirst({
      where: { id: { not: userId }, username: { equals: input.username, mode: 'insensitive' } },
      select: { id: true },
    });
    if (taken) throw conflict('Numele de utilizator este ocupat');
  }
  return prisma.user.update({ where: { id: userId }, data: input });
}

export async function changePassword(userId: string, input: z.infer<typeof ChangePasswordBody>) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await argon2.verify(user.passwordHash, input.currentPassword))) throw unauthorized('Parola curentă este greșită');
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(input.newPassword) } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
}

export async function setAvatar(userId: string, file: { buffer: Buffer; mimetype: string }) {
  const stored = await storage.save(file, 'avatars');
  return prisma.user.update({ where: { id: userId }, data: { avatarUrl: stored.url } });
}

/**
 * Ștergerea contului împreună cu datele personale (U1, GDPR art. 17).
 * Conținutul creat de utilizator este șters; rândul din `users` este anonimizat (nu șters),
 * pentru că deciziile de moderare, provocările și jurnalul de audit trebuie să rămână consistente.
 */
export async function deleteAccount(userId: string, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) throw notFound();
  if (!(await argon2.verify(user.passwordHash, password))) throw unauthorized('Parola este greșită');

  const images = await prisma.recipeImage.findMany({ where: { recipe: { authorId: userId } }, select: { storageId: true } });
  const cookPhotos = await prisma.cookLog.findMany({
    where: { userId, photoStorageId: { not: null } },
    select: { photoStorageId: true },
  });
  const helpPhotos = await prisma.helpRequest.findMany({
    where: { userId, photoStorageId: { not: null } },
    select: { photoStorageId: true },
  });
  // rețetele altora la care contoarele trebuie recalculate
  const likedRecipeIds = (await prisma.like.findMany({ where: { userId }, select: { recipeId: true } })).map((l) => l.recipeId);
  const cookedRecipeIds = (await prisma.cookLog.findMany({ where: { userId }, select: { recipeId: true } })).map((c) => c.recipeId);

  const anonId = randomUUID().slice(0, 8);
  await prisma.$transaction(async (tx) => {
    await tx.challengeWinner.deleteMany({ where: { userId } });
    await tx.helpAnswer.deleteMany({ where: { userId } });
    await tx.helpRequest.deleteMany({ where: { userId } });
    await tx.cookLog.deleteMany({ where: { userId } });
    await tx.recipe.deleteMany({ where: { authorId: userId } });
    await tx.comment.deleteMany({ where: { userId } });
    await tx.like.deleteMany({ where: { userId } });
    await tx.collection.deleteMany({ where: { userId } });
    await tx.follow.deleteMany({ where: { OR: [{ followerId: userId }, { followeeId: userId }] } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.pointTransaction.deleteMany({ where: { userId } });
    await tx.userBadge.deleteMany({ where: { userId } });
    await tx.refreshToken.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted-${anonId}-${user.id}@deleted.flavora.invalid`,
        username: `cont_sters_${anonId}`,
        displayName: 'Cont șters',
        bio: null,
        avatarUrl: null,
        passwordHash: randomBytes(32).toString('hex'),
        birthDate: new Date('1900-01-01T00:00:00Z'),
        points: 0,
        role: 'USER',
        deletedAt: new Date(),
      },
    });
    const affected = [...new Set([...likedRecipeIds, ...cookedRecipeIds])];
    for (const recipeId of affected) {
      // secvențial: într-o tranzacție interactivă toate interogările folosesc aceeași conexiune
      const likesCount = await tx.like.count({ where: { recipeId } });
      const cookedCount = await tx.cookLog.count({ where: { recipeId, outcome: 'SUCCESS', status: 'VISIBLE' } });
      await tx.recipe.updateMany({ where: { id: recipeId }, data: { likesCount, cookedCount } });
    }
  });

  // Fișierele se șterg după tranzacție; o eroare de stocare nu trebuie să blocheze ștergerea contului.
  const files = [
    ...images.map((i) => i.storageId),
    ...cookPhotos.map((c) => c.photoStorageId!),
    ...helpPhotos.map((h) => h.photoStorageId!),
  ];
  await Promise.allSettled(files.map((id) => storage.remove(id)));
}

export async function getPublicProfile(username: string) {
  const user = await prisma.user.findFirst({
    where: { username: { equals: username, mode: 'insensitive' }, deletedAt: null },
    include: {
      _count: { select: { recipes: { where: { status: 'VISIBLE', visibility: 'PUBLIC' } }, followers: true, following: true } },
      badges: { include: { badge: true }, orderBy: { awardedAt: 'desc' } },
    },
  });
  if (!user) throw notFound('Utilizatorul nu există');
  return user;
}
