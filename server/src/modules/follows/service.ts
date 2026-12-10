/**
 * Urmărirea altor utilizatori și fluxul personalizat (U8). Fluxul are rețetele publice noi și
 * „Am gătit-o”-urile reușite ale celor pe care îi urmărești, cele mai noi primele, cu paginare după cursor.
 */
import { badRequest, notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Tx } from '../gamification/service.js';
import { followMessage, links, newRecipeMessage } from '../notifications/messages.js';
import { notify } from '../notifications/service.js';
import { recipeSummaryInclude } from '../recipes/serializers.js';
import type { z } from 'zod';
import type { FeedQuery } from './schemas.js';
import { cookedItem, feedCookLogInclude, recipeItem, type FeedItem } from './serializers.js';

export type FollowResult = { following: boolean; followersCount: number };

const followersCount = (tx: Tx, userId: string) => tx.follow.count({ where: { followeeId: userId } });

/** Idempotent. Cel urmărit primește o notificare doar prima dată (urmărire–renunțare–urmărire nu-l bombardează). */
export async function follow(followerId: string, followeeId: string): Promise<FollowResult> {
  if (followerId === followeeId) throw badRequest('Nu te poți urmări pe tine');
  const target = await prisma.user.findUnique({ where: { id: followeeId }, select: { deletedAt: true } });
  if (!target || target.deletedAt) throw notFound('Utilizatorul nu există');

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.follow.createMany({ data: [{ followerId, followeeId }], skipDuplicates: true });
    if (count) {
      const follower = await tx.user.findUniqueOrThrow({
        where: { id: followerId },
        select: { username: true, displayName: true },
      });
      const link = links.profile(follower.username);
      const already = await tx.notification.count({ where: { userId: followeeId, type: 'FOLLOW', link } });
      if (!already)
        await notify(tx, [{ userId: followeeId, type: 'FOLLOW', message: followMessage(follower.displayName), link }]);
    }
    return { following: true, followersCount: await followersCount(tx, followeeId) };
  });
}

/** Idempotent. */
export async function unfollow(followerId: string, followeeId: string): Promise<FollowResult> {
  await prisma.follow.deleteMany({ where: { followerId, followeeId } });
  return { following: false, followersCount: await followersCount(prisma, followeeId) };
}

export async function isFollowing(followerId: string | undefined, followeeId: string): Promise<boolean> {
  if (!followerId || followerId === followeeId) return false;
  return !!(await prisma.follow.findUnique({
    where: { followerId_followeeId: { followerId, followeeId } },
    select: { followerId: true },
  }));
}

/**
 * Urmăritorii află de o rețetă nouă (U15), dar doar când devine publică, și o singură dată pe rețetă:
 * o rețetă privată făcută publică mai târziu anunță atunci, iar comutarea repetată nu mai anunță.
 * Se apelează în tranzacția care o creează sau o face publică.
 */
export async function notifyFollowersOfRecipe(tx: Tx, recipe: { id: string; title: string; authorId: string }) {
  const link = links.recipe(recipe.id);
  if (await tx.notification.count({ where: { type: 'NEW_RECIPE', link } })) return;
  const [author, followers] = await Promise.all([
    tx.user.findUniqueOrThrow({ where: { id: recipe.authorId }, select: { displayName: true } }),
    tx.follow.findMany({ where: { followeeId: recipe.authorId }, select: { followerId: true } }),
  ]);
  const message = newRecipeMessage(author.displayName, recipe.title);
  await notify(
    tx,
    followers.map((f) => ({ userId: f.followerId, type: 'NEW_RECIPE' as const, message, link })),
  );
}

// ───────────── Fluxul ─────────────

/**
 * Elementele se ordonează descrescător după (createdAt, tip, id), cu RECIPE înaintea COOKED la
 * aceeași secundă. Cursorul e ultimul element trimis; pagina următoare începe strict după el.
 */
type Cursor = { t: Date; kind: FeedItem['kind']; id: string };

const encodeCursor = (c: { createdAt: Date; kind: FeedItem['kind']; id: string }) =>
  Buffer.from(JSON.stringify([c.createdAt.toISOString(), c.kind, c.id])).toString('base64url');

function decodeCursor(raw: string): Cursor {
  try {
    const [t, kind, id] = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as [string, string, string];
    const date = new Date(t);
    if (Number.isNaN(date.getTime()) || (kind !== 'RECIPE' && kind !== 'COOKED') || typeof id !== 'string')
      throw new Error();
    return { t: date, kind, id };
  } catch {
    throw badRequest('Cursor invalid');
  }
}

const KIND_RANK = { RECIPE: 1, COOKED: 0 } as const;

/** Condiția „strict după cursor” pentru un tabel ale cărui rânduri au toate tipul `kind`. */
function after(cursor: Cursor | undefined, kind: FeedItem['kind']) {
  if (!cursor) return {};
  const older = { createdAt: { lt: cursor.t } };
  const rowRank = KIND_RANK[kind];
  const cursorRank = KIND_RANK[cursor.kind];
  if (rowRank > cursorRank) return older; // la aceeași secundă, tipul acesta a venit deja
  if (rowRank < cursorRank) return { createdAt: { lte: cursor.t } }; // la aceeași secundă, tipul acesta urmează
  return { OR: [older, { createdAt: cursor.t, id: { lt: cursor.id } }] };
}

const compare = (a: FeedItem, b: FeedItem) =>
  b.createdAt.getTime() - a.createdAt.getTime() ||
  KIND_RANK[b.kind] - KIND_RANK[a.kind] ||
  (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export type FeedPage = { items: FeedItem[]; nextCursor: string | null; followingCount: number };

export async function getFeed(userId: string, query: z.infer<typeof FeedQuery>): Promise<FeedPage> {
  const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
  const followed = { followers: { some: { followerId: userId } } } satisfies Prisma.UserWhereInput;
  const publicRecipe = { status: 'VISIBLE', visibility: 'PUBLIC' } as const;
  // limit + 1 din fiecare tabel: dacă împreună sunt mai multe decât limit, mai există o pagină
  const take = query.limit + 1;

  const [followingCount, recipes, cooked] = await Promise.all([
    prisma.follow.count({ where: { followerId: userId } }),
    prisma.recipe.findMany({
      where: { ...publicRecipe, author: followed, ...after(cursor, 'RECIPE') },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      include: recipeSummaryInclude,
    }),
    prisma.cookLog.findMany({
      where: {
        outcome: 'SUCCESS',
        status: 'VISIBLE',
        user: followed,
        recipe: publicRecipe,
        ...after(cursor, 'COOKED'),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      include: feedCookLogInclude,
    }),
  ]);

  const merged = [...recipes.map(recipeItem), ...cooked.map(cookedItem)].sort(compare);
  const items = merged.slice(0, query.limit);
  const last = items.at(-1);
  return { items, nextCursor: merged.length > query.limit && last ? encodeCursor(last) : null, followingCount };
}
