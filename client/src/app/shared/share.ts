import type { RecipeDetail } from '../core/api/models';

type Shareable = Pick<RecipeDetail, 'id' | 'visibility' | 'status'> & { shareToken?: string | null };

/**
 * Linkul de distribuit al unei rețete (U6), sau null dacă ceilalți n-ar putea s-o vadă (privată, ascunsă).
 * La rețetele „doar cu link”, token-ul vine de la autor sau din linkul cu care a intrat vizitatorul (`?share=`).
 */
export function recipeShareLink(origin: string, recipe: Shareable, shareParam?: string): string | null {
  if (recipe.visibility === 'PRIVATE' || recipe.status !== 'VISIBLE') return null;
  const base = `${origin}/recipes/${recipe.id}`;
  if (recipe.visibility !== 'UNLISTED') return base;
  const token = recipe.shareToken || shareParam;
  return token ? `${base}?share=${encodeURIComponent(token)}` : null;
}

/** Pe telefon folosim meniul de distribuire al sistemului; pe desktop, copierea linkului. */
export function canShareNatively(): boolean {
  return typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
}
