import type { Prisma } from '../../generated/prisma/client.js';
import { cookLogInclude, toCookLog } from '../cooking/serializers.js';
import { recipeSummaryInclude, toRecipeSummary } from '../recipes/serializers.js';

export const feedCookLogInclude = {
  ...cookLogInclude,
  recipe: { include: recipeSummaryInclude },
} satisfies Prisma.CookLogInclude;

type RecipeRow = Prisma.RecipeGetPayload<{ include: typeof recipeSummaryInclude }>;
type CookLogRow = Prisma.CookLogGetPayload<{ include: typeof feedCookLogInclude }>;

/** Un element din flux (U8): o rețetă nouă sau un „Am gătit-o” reușit, de la cineva pe care îl urmărești. */
export type FeedItem =
  | { kind: 'RECIPE'; id: string; createdAt: Date; recipe: ReturnType<typeof toRecipeSummary> }
  | {
      kind: 'COOKED';
      id: string;
      createdAt: Date;
      recipe: ReturnType<typeof toRecipeSummary>;
      cookLog: ReturnType<typeof toCookLog>;
    };

export const recipeItem = (r: RecipeRow): FeedItem => ({
  kind: 'RECIPE',
  id: r.id,
  createdAt: r.createdAt,
  recipe: toRecipeSummary(r),
});

export const cookedItem = (l: CookLogRow): FeedItem => ({
  kind: 'COOKED',
  id: l.id,
  createdAt: l.createdAt,
  recipe: toRecipeSummary(l.recipe),
  cookLog: toCookLog(l),
});
