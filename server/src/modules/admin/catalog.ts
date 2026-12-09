/**
 * Administrarea catalogului (A2): categorii, tehnici și ingrediente. `slug` se generează din nume,
 * ca în restul proiectului. Numele e unic fără să conteze majusculele sau diacriticele (același slug).
 * Un element folosit în rețete nu se poate șterge. Fiecare schimbare intră în jurnalul de audit (Q8).
 */
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../lib/audit.js';
import { conflict, notFound } from '../../lib/errors.js';
import type { Paginated } from '../../lib/pagination.js';
import { prisma } from '../../lib/prisma.js';
import { slugify } from '../../lib/slug.js';
import { countText } from '../../lib/text.js';
import { techniqueBadges } from '../gamification/rules.js';
import type { Tx } from '../gamification/service.js';
import type { CategoryBody, IngredientBody, IngredientPatch, SearchQuery, TechniqueBody, TechniquePatch } from './schemas.js';

type Kind = 'category' | 'technique' | 'ingredient';

const TEXT: Record<Kind, { auditType: string; duplicate: string; missing: string; inUse: string; used: (n: number) => string }> = {
  category: {
    auditType: 'Category',
    duplicate: 'Există deja o categorie cu acest nume',
    missing: 'Categoria nu există',
    inUse: 'Categoria este folosită în rețete',
    used: (n) => `Categoria este folosită în ${countText(n, 'rețetă', 'rețete')}`,
  },
  technique: {
    auditType: 'Technique',
    duplicate: 'Există deja o tehnică cu acest nume',
    missing: 'Tehnica nu există',
    inUse: 'Tehnica este folosită în rețete',
    used: (n) => `Tehnica este folosită în ${countText(n, 'rețetă', 'rețete')}`,
  },
  ingredient: {
    auditType: 'Ingredient',
    duplicate: 'Există deja un ingredient cu acest nume',
    missing: 'Ingredientul nu există',
    inUse: 'Ingredientul este folosit în rețete',
    used: (n) => `Ingredientul este folosit în ${countText(n, 'rețetă', 'rețete')}`,
  },
};

const isPrismaError = (err: unknown, code: string) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

/**
 * Rulează schimbarea într-o tranzacție. Dacă între verificare și scriere o altă cerere a luat numele (P2002)
 * sau a folosit elementul într-o rețetă (P2003), răspunsul e tot 409, nu 500.
 */
async function write<T>(kind: Kind, fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(fn);
  } catch (err) {
    if (isPrismaError(err, 'P2002')) throw conflict(TEXT[kind].duplicate);
    if (isPrismaError(err, 'P2003')) throw conflict(TEXT[kind].inUse);
    throw err;
  }
}

async function assertNameFree(tx: Tx, kind: Kind, name: string, exceptId?: number) {
  const where = {
    OR: [{ name: { equals: name, mode: 'insensitive' as const } }, { slug: slugify(name) }],
    ...(exceptId !== undefined && { id: { not: exceptId } }),
  };
  const select = { id: true } as const;
  const taken =
    kind === 'category'
      ? await tx.category.findFirst({ where, select })
      : kind === 'technique'
        ? await tx.technique.findFirst({ where, select })
        : await tx.ingredient.findFirst({ where, select });
  if (taken) throw conflict(TEXT[kind].duplicate);
}

const logChange = (tx: Tx, adminId: string, kind: Kind, action: 'CATALOG_CREATED' | 'CATALOG_UPDATED' | 'CATALOG_DELETED', id: number, metadata: Prisma.InputJsonObject) =>
  audit(tx, { actorId: adminId, action, targetType: TEXT[kind].auditType, targetId: String(id), metadata });

/** Ce câmpuri s-au schimbat, pentru jurnal. */
function changedFields<T extends object>(before: T, input: Partial<T>): string[] {
  return (Object.keys(input) as (keyof T)[]).filter((k) => input[k] !== undefined && input[k] !== before[k]).map(String);
}

// ───────────── Categorii ─────────────

const categoryRow = { include: { _count: { select: { recipes: true } } } } as const;
type CategoryRow = Prisma.CategoryGetPayload<typeof categoryRow>;
const toCategory = (c: CategoryRow) => ({ id: c.id, name: c.name, slug: c.slug, recipesCount: c._count.recipes });

export async function listCategories() {
  return (await prisma.category.findMany({ orderBy: { name: 'asc' }, ...categoryRow })).map(toCategory);
}

export async function createCategory(adminId: string, { name }: z.infer<typeof CategoryBody>) {
  return write('category', async (tx) => {
    await assertNameFree(tx, 'category', name);
    const row = await tx.category.create({ data: { name, slug: slugify(name) }, ...categoryRow });
    await logChange(tx, adminId, 'category', 'CATALOG_CREATED', row.id, { name });
    return toCategory(row);
  });
}

export async function updateCategory(adminId: string, id: number, input: Partial<z.infer<typeof CategoryBody>>) {
  return write('category', async (tx) => {
    const before = await tx.category.findUnique({ where: { id } });
    if (!before) throw notFound(TEXT.category.missing);
    const changes = changedFields(before, input);
    if (input.name && changes.includes('name')) await assertNameFree(tx, 'category', input.name, id);
    const row = await tx.category.update({
      where: { id },
      data: input.name ? { name: input.name, slug: slugify(input.name) } : {},
      ...categoryRow,
    });
    if (changes.length) await logChange(tx, adminId, 'category', 'CATALOG_UPDATED', id, { name: row.name, previousName: before.name, changes });
    return toCategory(row);
  });
}

export async function deleteCategory(adminId: string, id: number) {
  await write('category', async (tx) => {
    const row = await tx.category.findUnique({ where: { id }, ...categoryRow });
    if (!row) throw notFound(TEXT.category.missing);
    // și rețetele șterse logic țin categoria (cheie străină)
    if (row._count.recipes) throw conflict(TEXT.category.used(row._count.recipes));
    await tx.category.delete({ where: { id } });
    await logChange(tx, adminId, 'category', 'CATALOG_DELETED', id, { name: row.name });
  });
}

// ───────────── Tehnici (cu insignele lor) ─────────────

const techniqueRow = { include: { _count: { select: { recipes: true } } } } as const;
type TechniqueRow = Prisma.TechniqueGetPayload<typeof techniqueRow>;
const toTechnique = (t: TechniqueRow) => ({ id: t.id, name: t.name, slug: t.slug, description: t.description, recipesCount: t._count.recipes });

export async function listTechniques() {
  return (await prisma.technique.findMany({ orderBy: { name: 'asc' }, ...techniqueRow })).map(toTechnique);
}

/** O tehnică nouă primește și cele trei insigne (bronz, argint, aur), ca tehnicile din seed. */
export async function createTechnique(adminId: string, input: z.infer<typeof TechniqueBody>) {
  return write('technique', async (tx) => {
    await assertNameFree(tx, 'technique', input.name);
    const row = await tx.technique.create({ data: { name: input.name, slug: slugify(input.name), description: input.description }, ...techniqueRow });
    await tx.badge.createMany({ data: techniqueBadges(row.name).map(({ tier, data }) => ({ ...data, tier, techniqueId: row.id })) });
    await logChange(tx, adminId, 'technique', 'CATALOG_CREATED', row.id, { name: row.name });
    return toTechnique(row);
  });
}

export async function updateTechnique(adminId: string, id: number, input: z.infer<typeof TechniquePatch>) {
  return write('technique', async (tx) => {
    const before = await tx.technique.findUnique({ where: { id } });
    if (!before) throw notFound(TEXT.technique.missing);
    const changes = changedFields(before, input);
    const renamed = !!input.name && changes.includes('name');
    if (renamed) await assertNameFree(tx, 'technique', input.name!, id);
    const row = await tx.technique.update({
      where: { id },
      data: { ...(input.name && { name: input.name, slug: slugify(input.name) }), ...(input.description !== undefined && { description: input.description }) },
      ...techniqueRow,
    });
    if (renamed) {
      for (const { tier, data } of techniqueBadges(row.name)) {
        await tx.badge.updateMany({ where: { techniqueId: id, tier }, data: { name: data.name, description: data.description } });
      }
    }
    if (changes.length) await logChange(tx, adminId, 'technique', 'CATALOG_UPDATED', id, { name: row.name, previousName: before.name, changes });
    return toTechnique(row);
  });
}

export async function deleteTechnique(adminId: string, id: number) {
  await write('technique', async (tx) => {
    const row = await tx.technique.findUnique({ where: { id }, ...techniqueRow });
    if (!row) throw notFound(TEXT.technique.missing);
    if (row._count.recipes) throw conflict(TEXT.technique.used(row._count.recipes));
    const challenges = await tx.challenge.count({ where: { techniqueId: id } });
    if (challenges) throw conflict(`Tehnica este folosită în ${countText(challenges, 'provocare', 'provocări')}`);
    const holders = await tx.userBadge.count({ where: { badge: { techniqueId: id } } });
    if (holders) throw conflict(`Insignele acestei tehnici au fost deja câștigate (${countText(holders, 'insignă', 'insigne')})`);
    await tx.badge.deleteMany({ where: { techniqueId: id } });
    await tx.technique.delete({ where: { id } });
    await logChange(tx, adminId, 'technique', 'CATALOG_DELETED', id, { name: row.name });
  });
}

// ───────────── Ingrediente ─────────────

const ingredientRow = { include: { _count: { select: { recipes: true } } } } as const;
type IngredientRow = Prisma.IngredientGetPayload<typeof ingredientRow>;
const toIngredient = (i: IngredientRow) => ({
  id: i.id,
  name: i.name,
  slug: i.slug,
  isStaple: i.isStaple,
  gramsPerMl: i.gramsPerMl,
  gramsPerPiece: i.gramsPerPiece,
  /** rândurile din rețete (un ingredient apare de obicei o dată într-o rețetă) */
  recipesCount: i._count.recipes,
});

/** Caută și fără diacritice („branza” găsește „brânză”), ca autocomplete-ul public. */
export async function listIngredients(query: z.infer<typeof SearchQuery>): Promise<Paginated<ReturnType<typeof toIngredient>>> {
  const where = query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' as const } }, { slug: { contains: slugify(query.q) } }] } : {};
  const [total, rows] = await Promise.all([
    prisma.ingredient.count({ where }),
    prisma.ingredient.findMany({ where, orderBy: { name: 'asc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize, ...ingredientRow }),
  ]);
  return { items: rows.map(toIngredient), page: query.page, pageSize: query.pageSize, total };
}

export async function createIngredient(adminId: string, input: z.infer<typeof IngredientBody>) {
  return write('ingredient', async (tx) => {
    await assertNameFree(tx, 'ingredient', input.name);
    const row = await tx.ingredient.create({ data: { ...input, slug: slugify(input.name) }, ...ingredientRow });
    await logChange(tx, adminId, 'ingredient', 'CATALOG_CREATED', row.id, { name: row.name });
    return toIngredient(row);
  });
}

export async function updateIngredient(adminId: string, id: number, input: z.infer<typeof IngredientPatch>) {
  return write('ingredient', async (tx) => {
    const before = await tx.ingredient.findUnique({ where: { id } });
    if (!before) throw notFound(TEXT.ingredient.missing);
    const changes = changedFields(before, input);
    if (input.name && changes.includes('name')) await assertNameFree(tx, 'ingredient', input.name, id);
    const row = await tx.ingredient.update({
      where: { id },
      data: { ...input, ...(input.name && { slug: slugify(input.name) }) },
      ...ingredientRow,
    });
    if (changes.length) await logChange(tx, adminId, 'ingredient', 'CATALOG_UPDATED', id, { name: row.name, previousName: before.name, changes });
    return toIngredient(row);
  });
}

export async function deleteIngredient(adminId: string, id: number) {
  await write('ingredient', async (tx) => {
    const row = await tx.ingredient.findUnique({ where: { id } });
    if (!row) throw notFound(TEXT.ingredient.missing);
    const used = await tx.recipe.count({ where: { ingredients: { some: { ingredientId: id } } } });
    if (used) throw conflict(TEXT.ingredient.used(used));
    await tx.ingredient.delete({ where: { id } });
    await logChange(tx, adminId, 'ingredient', 'CATALOG_DELETED', id, { name: row.name });
  });
}
