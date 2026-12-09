import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Ce rețete dintr-o colecție vede proprietarul: vizibile și publice, sau ale lui. E aceeași regulă ca
 * la salvare (assertCanAct): rețetele șterse, ascunse de moderare sau devenite private ori „doar cu link”
 * la alți autori nu se mai afișează și nu se numără, dar rămân în colecție dacă redevin vizibile.
 */
export const recipeVisibleTo = (userId: string): Prisma.RecipeWhereInput => ({
  status: 'VISIBLE',
  OR: [{ visibility: 'PUBLIC' }, { authorId: userId }],
});

export function collectionSummarySelect(userId: string) {
  const visible = { recipe: recipeVisibleTo(userId) };
  return {
    id: true,
    name: true,
    createdAt: true,
    _count: { select: { items: { where: visible } } },
    // coperta: poza rețetei salvate cel mai recent
    items: {
      where: visible,
      orderBy: [{ addedAt: 'desc' }, { recipeId: 'asc' }],
      take: 1,
      select: { recipe: { select: { images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } } } } },
    },
  } satisfies Prisma.CollectionSelect;
}

type SummaryRow = Prisma.CollectionGetPayload<{ select: ReturnType<typeof collectionSummarySelect> }>;

/** `containsRecipe` apare doar când lista e cerută cu `?recipeId=`. */
export function toCollectionSummary(c: SummaryRow, containsRecipe?: boolean) {
  return {
    id: c.id,
    name: c.name,
    recipesCount: c._count.items,
    coverUrl: c.items[0]?.recipe.images[0]?.url ?? null,
    createdAt: c.createdAt,
    containsRecipe,
  };
}
export type CollectionSummary = ReturnType<typeof toCollectionSummary>;
