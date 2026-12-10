import { randomBytes } from 'node:crypto';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { slugify } from '../../lib/slug.js';
import { storage } from '../../lib/storage/index.js';
import type { Paginated } from '../../lib/pagination.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../middleware/auth.js';
import { notifyFollowersOfRecipe } from '../follows/service.js';
import type { z } from 'zod';
import type { ByIngredientsQuery, CreateRecipeInput, ListRecipesQuery, UpdateRecipeInput } from './schemas.js';
import {
  recipeDetailInclude,
  recipeSummaryInclude,
  toFridgeRecipe,
  toRecipeDetail,
  toRecipeSummary,
  toUsefulTip,
  USEFUL_TIPS_ON_RECIPE,
  usefulTipSelect,
  type FridgeRecipe,
  type MissingIngredient,
  type RecipeSummary,
} from './serializers.js';

export const MAX_IMAGES_PER_RECIPE = 6;

/** Sfaturile utile fixate sus pe rețetă (U11): cele mai recent marcate, din cererile și răspunsurile vizibile. */
async function usefulTipsFor(recipeId: string) {
  const rows = await prisma.helpAnswer.findMany({
    where: { isUsefulTip: true, status: 'VISIBLE', helpRequest: { recipeId, status: 'VISIBLE' } },
    orderBy: [{ markedUsefulAt: 'desc' }, { id: 'desc' }],
    take: USEFUL_TIPS_ON_RECIPE,
    select: usefulTipSelect,
  });
  return rows.map(toUsefulTip);
}

/** Pentru butonul inimă (U6). */
async function isLikedBy(recipeId: string, userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  return !!(await prisma.like.findUnique({ where: { userId_recipeId: { userId, recipeId } }, select: { userId: true } }));
}

const newShareToken = () => randomBytes(16).toString('base64url');

/** Verifică existența categoriei, ingredientelor și tehnicilor înainte de scriere (CG4). */
async function assertReferences(input: UpdateRecipeInput) {
  const problems: Record<string, string> = {};
  if (input.categoryId !== undefined) {
    if (!(await prisma.category.findUnique({ where: { id: input.categoryId } }))) problems.categoryId = 'Categorie inexistentă';
  }
  if (input.ingredients) {
    const ids = [...new Set(input.ingredients.map((i) => i.ingredientId))];
    if ((await prisma.ingredient.count({ where: { id: { in: ids } } })) !== ids.length) problems.ingredients = 'Ingredient inexistent';
  }
  if (input.techniqueIds?.length) {
    const ids = [...new Set(input.techniqueIds)];
    if ((await prisma.technique.count({ where: { id: { in: ids } } })) !== ids.length) problems.techniqueIds = 'Tehnică inexistentă';
  }
  if (Object.keys(problems).length) throw badRequest('Referințe invalide', problems);
}

const nestedIngredients = (ingredients: NonNullable<UpdateRecipeInput['ingredients']>) =>
  ingredients.map((i, position) => ({
    ingredientId: i.ingredientId,
    quantity: i.quantity ?? null,
    unit: i.unit,
    note: i.note || null,
    position,
  }));
const nestedSteps = (steps: string[]) => steps.map((text, i) => ({ position: i + 1, text }));
const nestedTechniques = (ids: number[]) => [...new Set(ids)].map((techniqueId) => ({ techniqueId }));

export async function createRecipe(authorId: string, input: CreateRecipeInput) {
  await assertReferences(input);
  return prisma.$transaction(async (tx) => {
    const recipe = await tx.recipe.create({
      data: {
        authorId,
        title: input.title,
        searchTitle: slugify(input.title),
        description: input.description ?? null,
        categoryId: input.categoryId,
        servings: input.servings,
        prepMinutes: input.prepMinutes,
        difficulty: input.difficulty,
        visibility: input.visibility,
        shareToken: input.visibility === 'UNLISTED' ? newShareToken() : null,
        ingredients: { create: nestedIngredients(input.ingredients) },
        steps: { create: nestedSteps(input.steps) },
        techniques: { create: nestedTechniques(input.techniqueIds) },
      },
      include: recipeDetailInclude,
    });
    if (recipe.visibility === 'PUBLIC') await notifyFollowersOfRecipe(tx, recipe);
    return toRecipeDetail(recipe, authorId, [], false); // rețetă nouă: încă nu are sfaturi și aprecieri
  });
}

async function loadOwned(recipeId: string, user: AuthUser, opts: { allowAdmin?: boolean } = {}) {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId } });
  if (!recipe || recipe.status === 'DELETED') throw notFound('Rețeta nu există');
  const isAuthor = recipe.authorId === user.id;
  if (!isAuthor && !(opts.allowAdmin && user.role === 'ADMIN')) throw forbidden('Doar autorul poate modifica rețeta');
  return recipe;
}

/** Listele trimise (ingrediente, pași, tehnici) înlocuiesc complet listele existente. */
export async function updateRecipe(recipeId: string, user: AuthUser, input: UpdateRecipeInput) {
  const recipe = await loadOwned(recipeId, user);
  await assertReferences(input);
  const { ingredients, steps, techniqueIds, visibility, ...scalar } = input;

  const data: Prisma.RecipeUpdateInput = { ...scalar };
  if (scalar.title !== undefined) data.searchTitle = slugify(scalar.title);
  if (scalar.categoryId !== undefined) {
    delete (data as { categoryId?: number }).categoryId;
    data.category = { connect: { id: scalar.categoryId } };
  }
  if (visibility) {
    data.visibility = visibility;
    if (visibility === 'UNLISTED' && !recipe.shareToken) data.shareToken = newShareToken();
  }
  if (ingredients) data.ingredients = { deleteMany: {}, create: nestedIngredients(ingredients) };
  if (steps) data.steps = { deleteMany: {}, create: nestedSteps(steps) };
  if (techniqueIds) data.techniques = { deleteMany: {}, create: nestedTechniques(techniqueIds) };

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.recipe.update({ where: { id: recipeId }, data, include: recipeDetailInclude });
    // o rețetă privată sau „doar cu link” devenită publică își anunță urmăritorii (o singură dată)
    if (recipe.visibility !== 'PUBLIC' && row.visibility === 'PUBLIC' && row.status === 'VISIBLE') await notifyFollowersOfRecipe(tx, row);
    return row;
  });
  return toRecipeDetail(updated, user.id, await usefulTipsFor(recipeId), await isLikedBy(recipeId, user.id));
}

/**
 * Ștergere logică (status DELETED): păstrăm rândul ca istoricul „Am gătit-o” și punctele
 * să poată fi tratate consecvent (retragerea punctelor – M5, Sprint 5).
 */
export async function deleteRecipe(recipeId: string, user: AuthUser) {
  await loadOwned(recipeId, user, { allowAdmin: true });
  await prisma.recipe.update({ where: { id: recipeId }, data: { status: 'DELETED' } });
}

type Viewable = { authorId: string; status: string; visibility: string; shareToken: string | null };

/**
 * Cine poate vedea o rețetă (și ce ține de ea: „Am gătit-o”, cereri de ajutor).
 * Răspundem 404, nu 403, ca să nu dezvăluim că rețeta există.
 */
export function assertCanView(recipe: Viewable | null, viewer: AuthUser | undefined, shareToken?: string): asserts recipe {
  if (!recipe || recipe.status === 'DELETED') throw notFound('Rețeta nu există');
  const isAuthor = viewer?.id === recipe.authorId;
  const isStaff = viewer?.role === 'ADMIN' || viewer?.role === 'INFLUENCER';
  if (recipe.status === 'HIDDEN' && !isAuthor && !isStaff) throw notFound('Rețeta nu există');
  if (recipe.visibility === 'PRIVATE' && !isAuthor) throw notFound('Rețeta nu există');
  if (recipe.visibility === 'UNLISTED' && !isAuthor && (!shareToken || shareToken !== recipe.shareToken)) {
    throw notFound('Rețeta nu există');
  }
}

/**
 * Pe ce rețete poate un utilizator să scrie („Am gătit-o”, cerere de ajutor, răspuns):
 * vizibile și publice, sau ale lui. Pe rețetele nelistate citește doar cine are linkul.
 */
export function assertCanAct(
  recipe: { authorId: string; status: string; visibility: string } | null,
  userId: string,
): asserts recipe {
  if (!recipe || recipe.status !== 'VISIBLE' || (recipe.visibility !== 'PUBLIC' && recipe.authorId !== userId)) {
    throw notFound('Rețeta nu există');
  }
}

export async function getRecipe(recipeId: string, viewer: AuthUser | undefined, shareToken?: string) {
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId }, include: recipeDetailInclude });
  assertCanView(recipe, viewer, shareToken);
  const [tips, likedByMe] = await Promise.all([usefulTipsFor(recipeId), isLikedBy(recipeId, viewer?.id)]);
  return toRecipeDetail(recipe, viewer?.id, tips, likedByMe);
}

const ORDER: Record<z.infer<typeof ListRecipesQuery>['sort'], Prisma.RecipeOrderByWithRelationInput[]> = {
  new: [{ createdAt: 'desc' }],
  popular: [{ likesCount: 'desc' }, { cookedCount: 'desc' }, { createdAt: 'desc' }],
  cooked: [{ cookedCount: 'desc' }, { createdAt: 'desc' }],
};

export async function listRecipes(
  query: z.infer<typeof ListRecipesQuery>,
  viewer: AuthUser | undefined,
): Promise<Paginated<RecipeSummary>> {
  if (query.mine && !viewer) throw forbidden('Autentifică-te ca să îți vezi rețetele');

  const where: Prisma.RecipeWhereInput = query.mine
    ? { authorId: viewer!.id, status: { not: 'DELETED' } }
    : { status: 'VISIBLE', visibility: 'PUBLIC' };
  // Comparăm forma fără diacritice și fără majuscule: „zacusca” și „ZACUSCĂ” găsesc „Zacuscă”
  const searchKey = query.q ? slugify(query.q) : '';
  if (searchKey) where.searchTitle = { contains: searchKey };
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.difficulty) where.difficulty = query.difficulty;
  if (query.maxMinutes) where.prepMinutes = { lte: query.maxMinutes };
  if (query.techniqueId) where.techniques = { some: { techniqueId: query.techniqueId } };
  if (query.author) where.author = { username: { equals: query.author, mode: 'insensitive' } };

  const [total, rows] = await Promise.all([
    prisma.recipe.count({ where }),
    prisma.recipe.findMany({
      where,
      orderBy: ORDER[query.sort],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: recipeSummaryInclude,
    }),
  ]);
  return { items: rows.map(toRecipeSummary), page: query.page, pageSize: query.pageSize, total };
}

/**
 * „Ce am în frigider” (U3): rețetele publice care folosesc cel puțin unul dintre ingredientele alese,
 * ordonate după câte ingrediente lipsesc, apoi după cât de des au fost gătite. Ingredientele de bază
 * (`isStaple`: sare, piper, ulei…) se consideră existente și nu apar în `missing`.
 */
export async function listByIngredients(query: z.infer<typeof ByIngredientsQuery>): Promise<Paginated<FridgeRecipe>> {
  const { ids: selected, page, pageSize } = query;
  const selectedIds = Prisma.join(selected);

  const conditions = [Prisma.sql`r.status = 'VISIBLE'`, Prisma.sql`r.visibility = 'PUBLIC'`];
  if (query.categoryId) conditions.push(Prisma.sql`r."categoryId" = ${query.categoryId}`);
  // Fără cast explicit, PostgreSQL dă „operator does not exist: "Difficulty" = text”
  if (query.difficulty) conditions.push(Prisma.sql`r.difficulty = ${query.difficulty}::"Difficulty"`);
  if (query.maxMinutes) conditions.push(Prisma.sql`r."prepMinutes" <= ${query.maxMinutes}`);

  // O rețetă intră doar dacă folosește cel puțin un ingredient ales; altfel ar apărea orice rețetă cu sare
  const scored = Prisma.sql`
    SELECT r.id, r."cookedCount", r."createdAt",
           COUNT(*) FILTER (WHERE NOT (ri."ingredientId" IN (${selectedIds}) OR i."isStaple"))::int AS "missingCount"
    FROM "Recipe" r
    JOIN "RecipeIngredient" ri ON ri."recipeId" = r.id
    JOIN "Ingredient" i ON i.id = ri."ingredientId"
    WHERE ${Prisma.join(conditions, ' AND ')}
      AND EXISTS (SELECT 1 FROM "RecipeIngredient" s WHERE s."recipeId" = r.id AND s."ingredientId" IN (${selectedIds}))
    GROUP BY r.id`;

  const ranked = await prisma.$queryRaw<{ id: string; missingCount: number; total: number }[]>`
    WITH scored AS (${scored})
    SELECT id, "missingCount", COUNT(*) OVER()::int AS total
    FROM scored
    ORDER BY "missingCount" ASC, "cookedCount" DESC, "createdAt" DESC, id
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;

  if (!ranked.length) {
    // Pe o pagină de după ultima, COUNT(*) OVER() nu are niciun rând din care să fie citit
    const total =
      page === 1
        ? 0
        : (await prisma.$queryRaw<{ total: number }[]>`WITH scored AS (${scored}) SELECT COUNT(*)::int AS total FROM scored`)[0]
            .total;
    return { items: [], page, pageSize, total };
  }

  const ids = ranked.map((r) => r.id);
  const [recipes, missingRows] = await Promise.all([
    prisma.recipe.findMany({ where: { id: { in: ids } }, include: recipeSummaryInclude }),
    prisma.recipeIngredient.findMany({
      where: { recipeId: { in: ids }, ingredientId: { notIn: selected }, ingredient: { isStaple: false } },
      select: { recipeId: true, ingredient: { select: { id: true, name: true } } },
      orderBy: { position: 'asc' },
    }),
  ]);

  const byId = new Map(recipes.map((r) => [r.id, r]));
  const missingByRecipe = new Map<string, MissingIngredient[]>();
  for (const { recipeId, ingredient } of missingRows) {
    const list = missingByRecipe.get(recipeId) ?? [];
    list.push(ingredient);
    missingByRecipe.set(recipeId, list);
  }

  // Păstrăm ordinea din SQL; findMany nu o garantează
  const items = ranked.flatMap(({ id, missingCount }) => {
    const recipe = byId.get(id);
    return recipe ? [toFridgeRecipe(recipe, missingCount, missingByRecipe.get(id) ?? [])] : [];
  });
  return { items, page, pageSize, total: ranked[0].total };
}

export async function addImage(recipeId: string, user: AuthUser, file: { buffer: Buffer; mimetype: string }) {
  await loadOwned(recipeId, user);
  const count = await prisma.recipeImage.count({ where: { recipeId } });
  if (count >= MAX_IMAGES_PER_RECIPE) throw badRequest(`O rețetă poate avea cel mult ${MAX_IMAGES_PER_RECIPE} fotografii`);
  const stored = await storage.save(file, 'recipes');
  return prisma.recipeImage.create({
    data: { recipeId, url: stored.url, storageId: stored.storageId, position: count },
    select: { id: true, url: true, position: true },
  });
}

export async function removeImage(recipeId: string, imageId: string, user: AuthUser) {
  await loadOwned(recipeId, user);
  const image = await prisma.recipeImage.findFirst({ where: { id: imageId, recipeId } });
  if (!image) throw notFound('Imaginea nu există');
  await prisma.recipeImage.delete({ where: { id: imageId } });
  await storage.remove(image.storageId).catch((err) => console.warn('Nu am putut șterge fișierul', image.storageId, err));
}
