/**
 * Ținta unei raportări (U16), indiferent de tip: autorul, rețeta părinte, statusul și o previzualizare
 * pentru moderatori. Doar citește; verificările de acces le face apelantul (raportarea, coada de moderare).
 */
import type { ContentStatus, ReportTarget, Visibility } from '../../generated/prisma/enums.js';
import type { Tx } from '../gamification/service.js';
import { publicUserSelect, toPublicUser } from '../users/serializers.js';

export type TargetRecipe = {
  id: string;
  title: string;
  authorId: string;
  status: ContentStatus;
  visibility: Visibility;
  shareToken: string | null;
};

export type TargetPreview = {
  /** contextul: titlul rețetei sau numele utilizatorului */
  title: string;
  text: string | null;
  photoUrl: string | null;
  author: ReturnType<typeof toPublicUser>;
  /** calea din client unde se vede conținutul, cu ?share= la rețetele „doar cu link” */
  link: string;
};

export type ResolvedTarget = {
  targetType: ReportTarget;
  targetId: string;
  /** autorul conținutului; la USER, utilizatorul însuși */
  authorId: string;
  /** null la USER (contul nu are status) */
  status: ContentStatus | null;
  /** rețeta de care ține conținutul (la RECIPE, rețeta însăși); null la USER */
  recipe: TargetRecipe | null;
  /** la HELP_ANSWER: statusul cererii de ajutor */
  parentStatus?: ContentStatus;
  preview: TargetPreview;
};

const recipeSelect = { id: true, title: true, authorId: true, status: true, visibility: true, shareToken: true } as const;
const author = { select: publicUserSelect } as const;

type RecipeTab = 'gatit' | 'ajutor' | 'comentarii';

function recipeLink(recipe: TargetRecipe, tab?: RecipeTab) {
  const params = new URLSearchParams();
  if (recipe.visibility === 'UNLISTED' && recipe.shareToken) params.set('share', recipe.shareToken);
  if (tab) params.set('tab', tab);
  const query = params.toString();
  return `/recipes/${recipe.id}${query ? `?${query}` : ''}`;
}

/** null dacă ținta nu există (sau contul a fost șters). */
export async function resolveTarget(db: Tx, targetType: ReportTarget, targetId: string): Promise<ResolvedTarget | null> {
  const base = { targetType, targetId };
  switch (targetType) {
    case 'RECIPE': {
      const r = await db.recipe.findUnique({
        where: { id: targetId },
        select: { ...recipeSelect, description: true, author, images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } } },
      });
      if (!r) return null;
      const recipe: TargetRecipe = { id: r.id, title: r.title, authorId: r.authorId, status: r.status, visibility: r.visibility, shareToken: r.shareToken };
      return {
        ...base, authorId: r.authorId, status: r.status, recipe,
        preview: { title: r.title, text: r.description, photoUrl: r.images[0]?.url ?? null, author: toPublicUser(r.author), link: recipeLink(recipe) },
      };
    }
    case 'COOK_LOG': {
      const c = await db.cookLog.findUnique({ where: { id: targetId }, include: { user: author, recipe: { select: recipeSelect } } });
      if (!c) return null;
      return {
        ...base, authorId: c.userId, status: c.status, recipe: c.recipe,
        preview: { title: c.recipe.title, text: c.note, photoUrl: c.photoUrl, author: toPublicUser(c.user), link: recipeLink(c.recipe, 'gatit') },
      };
    }
    case 'COMMENT': {
      const c = await db.comment.findUnique({ where: { id: targetId }, include: { user: author, recipe: { select: recipeSelect } } });
      if (!c) return null;
      return {
        ...base, authorId: c.userId, status: c.status, recipe: c.recipe,
        preview: { title: c.recipe.title, text: c.text, photoUrl: null, author: toPublicUser(c.user), link: recipeLink(c.recipe, 'comentarii') },
      };
    }
    case 'HELP_REQUEST': {
      const h = await db.helpRequest.findUnique({ where: { id: targetId }, include: { user: author, recipe: { select: recipeSelect } } });
      if (!h) return null;
      return {
        ...base, authorId: h.userId, status: h.status, recipe: h.recipe,
        preview: { title: h.recipe.title, text: h.description, photoUrl: h.photoUrl, author: toPublicUser(h.user), link: recipeLink(h.recipe, 'ajutor') },
      };
    }
    case 'HELP_ANSWER': {
      const a = await db.helpAnswer.findUnique({
        where: { id: targetId },
        include: { user: author, helpRequest: { select: { status: true, recipe: { select: recipeSelect } } } },
      });
      if (!a) return null;
      const recipe = a.helpRequest.recipe;
      return {
        ...base, authorId: a.userId, status: a.status, recipe, parentStatus: a.helpRequest.status,
        preview: { title: recipe.title, text: a.text, photoUrl: null, author: toPublicUser(a.user), link: recipeLink(recipe, 'ajutor') },
      };
    }
    case 'USER': {
      const u = await db.user.findFirst({ where: { id: targetId, deletedAt: null }, select: { ...publicUserSelect, bio: true } });
      if (!u) return null;
      return {
        ...base, authorId: u.id, status: null, recipe: null,
        preview: { title: u.displayName, text: u.bio, photoUrl: u.avatarUrl, author: toPublicUser(u), link: `/u/${u.username}` },
      };
    }
  }
}
