/**
 * Colecții personale de rețete (U7). Sunt private: le vede și le modifică doar proprietarul,
 * iar o colecție a altcuiva răspunde 404, ca să nu dezvăluim că există.
 */
import { conflict, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { z } from 'zod';
import { assertCanAct } from '../recipes/service.js';
import { recipeSummaryInclude, toRecipeSummary, type RecipeSummary } from '../recipes/serializers.js';
import type { CollectionRecipesQuery } from './schemas.js';
import { collectionSummarySelect, recipeVisibleTo, toCollectionSummary, type CollectionSummary } from './serializers.js';

const DUPLICATE_NAME = 'Ai deja o colecție cu acest nume';

const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/**
 * Numele e unic per utilizator, fără să conteze majusculele („Deserturi” și „deserturi” ar arăta la fel
 * în listă). Indexul unic din DB prinde doar potrivirea exactă, deci verificăm și aici.
 */
async function assertNameFree(userId: string, name: string, exceptId?: string) {
  const taken = await prisma.collection.findFirst({
    where: { userId, name: { equals: name, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) },
    select: { id: true },
  });
  if (taken) throw conflict(DUPLICATE_NAME);
}

async function findOwned(id: string, userId: string): Promise<CollectionSummary> {
  const row = await prisma.collection.findFirst({ where: { id, userId }, select: collectionSummarySelect(userId) });
  if (!row) throw notFound('Colecția nu există');
  return toCollectionSummary(row);
}

/** Colecțiile mele, cele mai noi primele. Cu `recipeId`, fiecare spune dacă rețeta e deja în ea. */
export async function listCollections(userId: string, recipeId?: string): Promise<{ items: CollectionSummary[] }> {
  const rows = await prisma.collection.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: collectionSummarySelect(userId),
  });
  if (!recipeId) return { items: rows.map((r) => toCollectionSummary(r)) };

  const containing = new Set(
    (await prisma.collectionItem.findMany({ where: { recipeId, collection: { userId } }, select: { collectionId: true } })).map(
      (i) => i.collectionId,
    ),
  );
  return { items: rows.map((r) => toCollectionSummary(r, containing.has(r.id))) };
}

export async function createCollection(userId: string, name: string): Promise<CollectionSummary> {
  await assertNameFree(userId, name);
  try {
    const row = await prisma.collection.create({ data: { userId, name }, select: collectionSummarySelect(userId) });
    return toCollectionSummary(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(DUPLICATE_NAME); // creată între timp de o altă cerere
    throw err;
  }
}

/** Colecția și rețetele ei vizibile, cele salvate cel mai recent primele. */
export async function getCollection(
  id: string,
  userId: string,
  query: z.infer<typeof CollectionRecipesQuery>,
): Promise<{ collection: CollectionSummary; recipes: Paginated<RecipeSummary> }> {
  const collection = await findOwned(id, userId);
  const where = { collectionId: id, recipe: recipeVisibleTo(userId) };
  const rows = await prisma.collectionItem.findMany({
    where,
    orderBy: [{ addedAt: 'desc' }, { recipeId: 'asc' }],
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
    select: { recipe: { include: recipeSummaryInclude } },
  });
  return {
    collection,
    recipes: { items: rows.map((r) => toRecipeSummary(r.recipe)), page: query.page, pageSize: query.pageSize, total: collection.recipesCount },
  };
}

export async function renameCollection(id: string, userId: string, name: string): Promise<CollectionSummary> {
  await findOwned(id, userId);
  await assertNameFree(userId, name, id);
  try {
    await prisma.collection.update({ where: { id }, data: { name } });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(DUPLICATE_NAME);
    throw err;
  }
  return findOwned(id, userId);
}

export async function deleteCollection(id: string, userId: string) {
  await findOwned(id, userId);
  await prisma.collection.delete({ where: { id } }); // rețetele salvate se șterg în cascadă
}

/** Idempotent. Se pot salva doar rețetele pe care utilizatorul le poate folosi (publice sau ale lui). */
export async function addRecipe(id: string, userId: string, recipeId: string) {
  await findOwned(id, userId);
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, select: { authorId: true, status: true, visibility: true } });
  assertCanAct(recipe, userId);
  await prisma.collectionItem.createMany({ data: [{ collectionId: id, recipeId }], skipDuplicates: true });
}

/** Idempotent; merge și dacă rețeta nu mai e vizibilă. */
export async function removeRecipe(id: string, userId: string, recipeId: string) {
  await findOwned(id, userId);
  await prisma.collectionItem.deleteMany({ where: { collectionId: id, recipeId } });
}
