import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser } from '../../test/helpers.js';
import { LIMITS, POINTS } from '../gamification/rules.js';
import { award, likeSourceId } from '../gamification/service.js';

let categoryId: number;
let ingredientId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
});

async function createRecipe(token: string, visibility = 'PUBLIC') {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title: 'Rețetă apreciată', categoryId, servings: 2, prepMinutes: 20, difficulty: 'EASY', techniqueIds: [], visibility,
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe as { id: string; shareToken: string | null };
}

const like = (token: string, recipeId: string) => api().put(`/api/v1/recipes/${recipeId}/like`).set(bearer(token));
const unlike = (token: string, recipeId: string) => api().delete(`/api/v1/recipes/${recipeId}/like`).set(bearer(token));
const comment = (token: string, recipeId: string, text: string) =>
  api().post(`/api/v1/recipes/${recipeId}/comments`).set(bearer(token)).send({ text });

const points = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).points;
const likeTransactions = (authorId: string) => prisma.pointTransaction.findMany({ where: { userId: authorId, reason: 'LIKE_RECEIVED' } });

describe('Aprecieri (U6)', () => {
  it('aprecierea dublă e idempotentă: un singur punct pentru autor, likesCount 1, likedByMe', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const { id } = await createRecipe(author.token);

    expect((await like(fan.token, id).expect(200)).body).toEqual({ liked: true, likesCount: 1 });
    expect((await like(fan.token, id).expect(200)).body).toEqual({ liked: true, likesCount: 1 });

    expect(await points(author.user.id)).toBe(POINTS.likeReceived);
    const [tx] = await likeTransactions(author.user.id);
    expect(tx).toMatchObject({ amount: POINTS.likeReceived, sourceType: 'Like', sourceId: likeSourceId(fan.user.id, id), grantedById: fan.user.id });

    const seenByFan = (await api().get(`/api/v1/recipes/${id}`).set(bearer(fan.token)).expect(200)).body.recipe;
    expect(seenByFan).toMatchObject({ likesCount: 1, likedByMe: true });
    expect((await api().get(`/api/v1/recipes/${id}`).expect(200)).body.recipe.likedByMe).toBe(false);
    expect((await api().get(`/api/v1/recipes/${id}`).set(bearer(author.token)).expect(200)).body.recipe.likedByMe).toBe(false);
  });

  it('aprecieri și retrageri simultane: contorul și punctele rămân corecte', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const other = await registerUser();
    const { id } = await createRecipe(author.token);

    await Promise.all([like(fan.token, id), like(fan.token, id), like(fan.token, id), like(other.token, id)]);
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id } })).likesCount).toBe(2);
    expect(await points(author.user.id)).toBe(2 * POINTS.likeReceived);

    await Promise.all([unlike(fan.token, id), unlike(fan.token, id), like(other.token, id)]);
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id } })).likesCount).toBe(1);
    expect(await points(author.user.id)).toBe(POINTS.likeReceived);
  });

  it('propria rețetă se poate aprecia, dar nu aduce puncte', async () => {
    const author = await registerUser();
    const { id } = await createRecipe(author.token);
    expect((await like(author.token, id).expect(200)).body).toEqual({ liked: true, likesCount: 1 });
    expect(await points(author.user.id)).toBe(0);
    expect(await likeTransactions(author.user.id)).toHaveLength(0);
  });

  it(`peste ${LIMITS.likePointsPerDay} de puncte din aprecieri în 24 de ore: aprecierea se înregistrează, fără punct`, async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const { id } = await createRecipe(author.token);
    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < LIMITS.likePointsPerDay; i++) {
        await award(tx, { userId: author.user.id, amount: POINTS.likeReceived, reason: 'LIKE_RECEIVED', sourceType: 'Like', sourceId: `alt-${i}:${id}` });
      }
    });

    expect((await like(fan.token, id).expect(200)).body).toEqual({ liked: true, likesCount: 1 });
    expect(await points(author.user.id)).toBe(LIMITS.likePointsPerDay);

    // Fereastra e glisantă: după 24 de ore, o apreciere nouă aduce din nou punctul.
    await prisma.pointTransaction.updateMany({
      where: { userId: author.user.id },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    const other = await registerUser();
    await like(other.token, id).expect(200);
    expect(await points(author.user.id)).toBe(LIMITS.likePointsPerDay + POINTS.likeReceived);
  });

  it('retragerea aprecierii retrage și punctul; e idempotentă', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const { id } = await createRecipe(author.token);
    await like(fan.token, id).expect(200);

    expect((await unlike(fan.token, id).expect(200)).body).toEqual({ liked: false, likesCount: 0 });
    expect((await unlike(fan.token, id).expect(200)).body).toEqual({ liked: false, likesCount: 0 });
    expect(await points(author.user.id)).toBe(0);
    const [tx] = await likeTransactions(author.user.id);
    expect(tx.revokedAt).not.toBeNull();
  });

  it('apreciere – retragere – apreciere nu mai aduce un punct nou', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const { id } = await createRecipe(author.token);
    await like(fan.token, id).expect(200);
    await unlike(fan.token, id).expect(200);
    expect((await like(fan.token, id).expect(200)).body).toEqual({ liked: true, likesCount: 1 });

    expect(await points(author.user.id)).toBe(0);
    expect(await likeTransactions(author.user.id)).toHaveLength(1);
  });

  it('cere autentificare; rețeta privată sau nelistată a altcuiva → 404', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const priv = await createRecipe(author.token, 'PRIVATE');
    const unlisted = await createRecipe(author.token, 'UNLISTED');

    await api().put(`/api/v1/recipes/${priv.id}/like`).expect(401);
    await like(fan.token, priv.id).expect(404);
    await unlike(fan.token, priv.id).expect(404);
    await like(fan.token, unlisted.id).expect(404);
    await like(fan.token, '00000000-0000-0000-0000-000000000000').expect(404);
  });

  it('apare în istoricul de puncte al autorului, cu rețeta', async () => {
    const author = await registerUser();
    const fan = await registerUser();
    const { id } = await createRecipe(author.token);
    await like(fan.token, id).expect(200);

    const progress = (await api().get('/api/v1/users/me/progress').set(bearer(author.token)).expect(200)).body.progress;
    expect(progress.transactions[0]).toMatchObject({ reason: 'LIKE_RECEIVED', amount: 1, recipe: { id, title: 'Rețetă apreciată' } });
  });
});

describe('Comentarii (U6)', () => {
  it('adaugă și listează comentariile, cele mai noi primele; commentsCount pe detaliu', async () => {
    const author = await registerUser();
    const reader = await registerUser();
    const { id } = await createRecipe(author.token);

    const first = await comment(reader.token, id, '  Arată foarte bine!  ').expect(201);
    expect(first.body.comment).toMatchObject({ recipeId: id, text: 'Arată foarte bine!', author: { id: reader.user.id } });
    await comment(author.token, id, 'Mulțumesc!').expect(201);

    const list = (await api().get(`/api/v1/recipes/${id}/comments`).expect(200)).body;
    expect(list.total).toBe(2);
    expect(list.items.map((c: { text: string }) => c.text)).toEqual(['Mulțumesc!', 'Arată foarte bine!']);
    expect((await api().get(`/api/v1/recipes/${id}`).expect(200)).body.recipe.commentsCount).toBe(2);
    expect(await points(reader.user.id)).toBe(0); // comentariile nu dau puncte
  });

  it('comentariu gol sau prea lung → 400', async () => {
    const author = await registerUser();
    const { id } = await createRecipe(author.token);
    await comment(author.token, id, '   ').expect(400);
    await api().post(`/api/v1/recipes/${id}/comments`).set(bearer(author.token)).send({}).expect(400);
    await comment(author.token, id, 'a'.repeat(1001)).expect(400);
  });

  it('doar autorul își șterge comentariul (altcineva → 403); după ștergere nu mai apare', async () => {
    const author = await registerUser();
    const reader = await registerUser();
    const { id } = await createRecipe(author.token);
    const c = (await comment(reader.token, id, 'De șters')).body.comment;

    await api().delete(`/api/v1/comments/${c.id}`).set(bearer(author.token)).expect(403);
    await api().delete(`/api/v1/comments/${c.id}`).set(bearer(reader.token)).expect(204);
    await api().delete(`/api/v1/comments/${c.id}`).set(bearer(reader.token)).expect(404);

    expect((await api().get(`/api/v1/recipes/${id}/comments`).expect(200)).body.total).toBe(0);
    expect((await api().get(`/api/v1/recipes/${id}`).expect(200)).body.recipe.commentsCount).toBe(0);
  });

  it('comentariile ascunse de moderare nu apar în listă și nu se numără', async () => {
    const author = await registerUser();
    const reader = await registerUser();
    const { id } = await createRecipe(author.token);
    const hidden = (await comment(reader.token, id, 'Va fi ascuns')).body.comment;
    await comment(reader.token, id, 'Rămâne vizibil').expect(201);
    await prisma.comment.update({ where: { id: hidden.id }, data: { status: 'HIDDEN' } });

    const list = (await api().get(`/api/v1/recipes/${id}/comments`).expect(200)).body;
    expect(list.items.map((c: { text: string }) => c.text)).toEqual(['Rămâne vizibil']);
    expect((await api().get(`/api/v1/recipes/${id}`).expect(200)).body.recipe.commentsCount).toBe(1);
  });

  it('respectă vizibilitatea rețetei: privată → 404; nelistată se citește doar cu linkul', async () => {
    const author = await registerUser();
    const reader = await registerUser();
    const priv = await createRecipe(author.token, 'PRIVATE');
    const unlisted = await createRecipe(author.token, 'UNLISTED');

    await api().get(`/api/v1/recipes/${priv.id}/comments`).set(bearer(reader.token)).expect(404);
    await comment(reader.token, priv.id, 'Nu se poate').expect(404);
    await api().post(`/api/v1/recipes/${priv.id}/comments`).send({ text: 'Fără cont' }).expect(401);

    await api().get(`/api/v1/recipes/${unlisted.id}/comments`).expect(404);
    await api().get(`/api/v1/recipes/${unlisted.id}/comments?share=${unlisted.shareToken}`).expect(200);
  });
});
