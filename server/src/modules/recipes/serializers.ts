import type { Prisma } from '../../generated/prisma/client.js';
import { publicUserSelect, toPublicUser } from '../users/serializers.js';

export const recipeSummaryInclude = {
  author: { select: publicUserSelect },
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
} satisfies Prisma.RecipeInclude;

export const recipeDetailInclude = {
  author: { select: publicUserSelect },
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { position: 'asc' }, select: { id: true, url: true, position: true } },
  steps: { orderBy: { position: 'asc' }, select: { position: true, text: true } },
  ingredients: {
    orderBy: { position: 'asc' },
    include: { ingredient: { select: { id: true, name: true, isStaple: true, gramsPerMl: true, gramsPerPiece: true } } },
  },
  techniques: { include: { technique: { select: { id: true, name: true, slug: true } } } },
  _count: { select: { helpRequests: { where: { status: 'VISIBLE' } }, comments: { where: { status: 'VISIBLE' } } } },
} satisfies Prisma.RecipeInclude;

/** Sfaturile utile fixate sus pe rețetă (U11): cele mai recente marcate. */
export const USEFUL_TIPS_ON_RECIPE = 3;

export const usefulTipSelect = {
  id: true,
  text: true,
  markedUsefulAt: true,
  user: { select: publicUserSelect },
} satisfies Prisma.HelpAnswerSelect;

type UsefulTipRow = Prisma.HelpAnswerGetPayload<{ select: typeof usefulTipSelect }>;

export function toUsefulTip(a: UsefulTipRow) {
  return { id: a.id, text: a.text, author: toPublicUser(a.user), markedUsefulAt: a.markedUsefulAt! };
}
export type UsefulTip = ReturnType<typeof toUsefulTip>;

type SummaryRow = Prisma.RecipeGetPayload<{ include: typeof recipeSummaryInclude }>;
type DetailRow = Prisma.RecipeGetPayload<{ include: typeof recipeDetailInclude }>;

export function toRecipeSummary(r: SummaryRow) {
  return {
    id: r.id,
    title: r.title,
    coverUrl: r.images[0]?.url ?? null,
    difficulty: r.difficulty,
    prepMinutes: r.prepMinutes,
    servings: r.servings,
    visibility: r.visibility,
    status: r.status,
    likesCount: r.likesCount,
    cookedCount: r.cookedCount,
    category: r.category,
    author: toPublicUser(r.author),
    createdAt: r.createdAt,
  };
}
export type RecipeSummary = ReturnType<typeof toRecipeSummary>;

/** Rezultat „Ce am în frigider” (U3): `missing` exclude ingredientele de bază (isStaple). */
export type MissingIngredient = { id: number; name: string };
export type FridgeRecipe = RecipeSummary & { missingCount: number; missing: MissingIngredient[] };

export function toFridgeRecipe(r: SummaryRow, missingCount: number, missing: MissingIngredient[]): FridgeRecipe {
  return { ...toRecipeSummary(r), missingCount, missing };
}

/** `likedByMe` e false pentru vizitatorii neautentificați. */
export function toRecipeDetail(r: DetailRow, viewerId: string | undefined, usefulTips: UsefulTip[], likedByMe: boolean) {
  const isAuthor = viewerId === r.authorId;
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    servings: r.servings,
    prepMinutes: r.prepMinutes,
    difficulty: r.difficulty,
    visibility: r.visibility,
    status: r.status,
    shareToken: isAuthor ? r.shareToken : undefined,
    likesCount: r.likesCount,
    likedByMe,
    cookedCount: r.cookedCount,
    commentsCount: r._count.comments,
    category: r.category,
    author: toPublicUser(r.author),
    images: r.images,
    steps: r.steps,
    ingredients: r.ingredients.map((i) => ({
      ingredientId: i.ingredientId,
      name: i.ingredient.name,
      isStaple: i.ingredient.isStaple,
      gramsPerMl: i.ingredient.gramsPerMl,
      gramsPerPiece: i.ingredient.gramsPerPiece,
      quantity: i.quantity,
      unit: i.unit,
      note: i.note,
    })),
    techniques: r.techniques.map((t) => t.technique),
    usefulTips,
    helpRequestsCount: r._count.helpRequests,
    isAuthor,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}
export type RecipeDetail = ReturnType<typeof toRecipeDetail>;
