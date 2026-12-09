import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { LIMITS, POINTS } from '../gamification/rules.js';
import { award } from '../gamification/service.js';

let categoryId: number;
let ingredientId: number;
let techniques: { id: number; name: string }[];

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
  techniques = (await api().get('/api/v1/techniques')).body.items;
});

type Opts = { difficulty?: 'EASY' | 'MEDIUM' | 'HARD'; techniqueIds?: number[]; visibility?: string };

async function createRecipe(token: string, opts: Opts = {}) {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title: 'Rețetă de gătit', categoryId, servings: 2, prepMinutes: 20, difficulty: opts.difficulty ?? 'EASY',
      techniqueIds: opts.techniqueIds ?? [], visibility: opts.visibility ?? 'PUBLIC',
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

const png = { filename: 'poza.png', contentType: 'image/png' };

/** „Mi-a ieșit”, cu poză și notă. */
const cookOk = (token: string, recipeId: string, note = 'A ieșit bine') =>
  api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(token)).field('outcome', 'SUCCESS').field('note', note).attach('image', TINY_PNG, png);

const points = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).points;
const cookedCount = async (recipeId: string) => (await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId } })).cookedCount;

describe('„Am gătit-o” – puncte (U9, U12)', () => {
  it.each([
    ['EASY', POINTS.cookedRecipe.EASY],
    ['MEDIUM', POINTS.cookedRecipe.MEDIUM],
    ['HARD', POINTS.cookedRecipe.HARD],
  ] as const)('rețetă %s: +%i pentru cel care gătește, +5 pentru autor', async (difficulty, expected) => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token, { difficulty });

    const res = await cookOk(cook.token, recipeId).expect(201);
    expect(res.body.reward).toMatchObject({ points: expected, badges: [] });
    expect(res.body.reward.noPointsReason).toBeUndefined();
    expect(res.body.cookLog).toMatchObject({ outcome: 'SUCCESS', note: 'A ieșit bine', author: { id: cook.user.id } });
    expect(res.body.cookLog.photoUrl).toMatch(/\/uploads\/cooked\//);
    expect(res.body.helpRequestId).toBeUndefined();

    expect(await points(cook.user.id)).toBe(expected);
    expect(await points(author.user.id)).toBe(POINTS.recipeCookedByOther);
    expect(await cookedCount(recipeId)).toBe(1);

    const authorTx = await prisma.pointTransaction.findFirstOrThrow({ where: { userId: author.user.id } });
    expect(authorTx).toMatchObject({ reason: 'RECIPE_COOKED_BY_OTHER', sourceType: 'CookLog', sourceId: res.body.cookLog.id, grantedById: cook.user.id });
  });

  it('nu dă puncte pentru propria rețetă (OWN_RECIPE)', async () => {
    const { token, user } = await registerUser();
    const recipeId = await createRecipe(token);
    const res = await cookOk(token, recipeId).expect(201);
    expect(res.body.reward).toMatchObject({ points: 0, noPointsReason: 'OWN_RECIPE' });
    expect(await points(user.id)).toBe(0);
    expect(await cookedCount(recipeId)).toBe(1);
  });

  it('a doua oară pe aceeași rețetă: 0 puncte, iar autorul nu mai primește +5', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    await cookOk(cook.token, recipeId).expect(201);

    const again = await cookOk(cook.token, recipeId, 'Încă o dată').expect(201);
    expect(again.body.reward).toMatchObject({ points: 0, noPointsReason: 'ALREADY_REWARDED' });
    expect(await points(cook.user.id)).toBe(POINTS.cookedRecipe.EASY);
    expect(await points(author.user.id)).toBe(POINTS.recipeCookedByOther);
    expect(await cookedCount(recipeId)).toBe(2);
  });

  it('două cereri simultane pe aceeași rețetă primesc puncte o singură dată', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    const results = await Promise.all([cookOk(cook.token, recipeId), cookOk(cook.token, recipeId), cookOk(cook.token, recipeId)]);
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);
    expect(results.map((r) => r.body.reward.points).sort()).toEqual([0, 0, POINTS.cookedRecipe.EASY]);
    expect(await points(cook.user.id)).toBe(POINTS.cookedRecipe.EASY);
    expect(await points(author.user.id)).toBe(POINTS.recipeCookedByOther);
    expect(await cookedCount(recipeId)).toBe(3);
  });

  it('doi utilizatori care își gătesc simultan rețetele unul altuia primesc amândoi punctele', async () => {
    const a = await registerUser();
    const b = await registerUser();
    const [ra, rb] = [await createRecipe(a.token), await createRecipe(b.token)];
    const [x, y] = await Promise.all([cookOk(a.token, rb), cookOk(b.token, ra)]);
    expect([x.status, y.status]).toEqual([201, 201]);
    const expected = POINTS.cookedRecipe.EASY + POINTS.recipeCookedByOther;
    expect([await points(a.user.id), await points(b.user.id)]).toEqual([expected, expected]);
  });

  it(`a ${LIMITS.cookedRecipesPerDay + 1}-a rețetă punctată în 24 de ore nu mai aduce puncte (DAILY_LIMIT)`, async () => {
    const author = await registerUser();
    const cook = await registerUser();
    for (let i = 0; i < LIMITS.cookedRecipesPerDay; i++) {
      const res = await cookOk(cook.token, await createRecipe(author.token)).expect(201);
      expect(res.body.reward.points).toBe(POINTS.cookedRecipe.EASY);
    }
    const over = await cookOk(cook.token, await createRecipe(author.token)).expect(201);
    expect(over.body.reward).toMatchObject({ points: 0, noPointsReason: 'DAILY_LIMIT' });
    expect(await points(cook.user.id)).toBe(LIMITS.cookedRecipesPerDay * POINTS.cookedRecipe.EASY);
    expect(await points(author.user.id)).toBe(LIMITS.cookedRecipesPerDay * POINTS.recipeCookedByOther);
  });

  it('fereastra de 24 de ore e glisantă: punctele de acum 25 de ore nu mai contează', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    for (let i = 0; i < LIMITS.cookedRecipesPerDay; i++) await cookOk(cook.token, await createRecipe(author.token)).expect(201);
    await prisma.pointTransaction.updateMany({
      where: { userId: cook.user.id },
      data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
    });
    const res = await cookOk(cook.token, await createRecipe(author.token)).expect(201);
    expect(res.body.reward.points).toBe(POINTS.cookedRecipe.EASY);
  });

  it('anunță urcarea în rang', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    await prisma.$transaction((tx) =>
      award(tx, { userId: cook.user.id, amount: 95, reason: 'ADMIN_ADJUSTMENT', sourceType: 'Seed', sourceId: cook.user.id }),
    );
    const res = await cookOk(cook.token, await createRecipe(author.token)).expect(201);
    expect(res.body.reward.rankUp).toEqual({ rank: 'AJUTOR_DE_BUCATAR', label: 'Ajutor de bucătar' });
  });
});

describe('„Am gătit-o” – validare și acces', () => {
  it('SUCCESS fără poză → 400; FAILED fără notă → 400; fișier care nu e imagine → 400', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    const url = `/api/v1/recipes/${recipeId}/cooked`;

    const noPhoto = await api().post(url).set(bearer(cook.token)).field('outcome', 'SUCCESS').field('note', 'fără poză').expect(400);
    expect(noPhoto.body.error.message).toMatch(/fotografie/);

    const noNote = await api().post(url).set(bearer(cook.token)).field('outcome', 'FAILED').attach('image', TINY_PNG, png).expect(400);
    expect(noNote.body.error.message).toMatch(/Descrie/);

    await api().post(url).set(bearer(cook.token)).field('outcome', 'FAILED').field('note', '   ').expect(400);
    await api().post(url).set(bearer(cook.token)).field('outcome', 'POATE').field('note', 'x').expect(400);
    await api()
      .post(url)
      .set(bearer(cook.token))
      .field('outcome', 'SUCCESS')
      .attach('image', Buffer.from('nu sunt o imagine'), png)
      .expect(400);
    await api()
      .post(url)
      .set(bearer(cook.token))
      .field('outcome', 'SUCCESS')
      .attach('image', Buffer.from('text'), { filename: 'a.txt', contentType: 'text/plain' })
      .expect(400);

    expect(await prisma.cookLog.count({ where: { recipeId } })).toBe(0);
    expect(await cookedCount(recipeId)).toBe(0);
  });

  it('cere autentificare; rețeta privată a altcuiva → 404', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    await cookOk('', await createRecipe(author.token)).expect(401);
    const priv = await createRecipe(author.token, { visibility: 'PRIVATE' });
    await cookOk(cook.token, priv).expect(404);
    await api().get(`/api/v1/recipes/${priv}/cooked`).expect(404);
    await cookOk(author.token, priv).expect(201); // propria rețetă privată se poate găti
  });

  it('un utilizator suspendat primește 403', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    await prisma.user.update({ where: { id: cook.user.id }, data: { suspendedUntil: new Date(Date.now() + 86_400_000) } });
    await cookOk(cook.token, recipeId).expect(403);
  });
});

describe('„Nu a ieșit” → cerere de ajutor (U9, U10)', () => {
  it('creează un HelpRequest legat de jurnal și nu acordă puncte', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token, { difficulty: 'MEDIUM' });

    const res = await api()
      .post(`/api/v1/recipes/${recipeId}/cooked`)
      .set(bearer(cook.token))
      .field('outcome', 'FAILED')
      .field('note', 'Smântâna s-a brânzit când am pus-o în ciorbă')
      .attach('image', TINY_PNG, png)
      .expect(201);
    expect(res.body.reward).toBeUndefined();
    expect(res.body.helpRequestId).toEqual(expect.any(String));

    const help = await prisma.helpRequest.findUniqueOrThrow({ where: { id: res.body.helpRequestId } });
    expect(help).toMatchObject({
      recipeId, userId: cook.user.id, cookLogId: res.body.cookLog.id,
      description: 'Smântâna s-a brânzit când am pus-o în ciorbă', photoUrl: res.body.cookLog.photoUrl,
    });
    expect(await points(cook.user.id)).toBe(0);
    expect(await points(author.user.id)).toBe(0);
    expect(await cookedCount(recipeId)).toBe(0);

    // eșecul fără poză e permis
    await api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(cook.token)).field('outcome', 'FAILED').field('note', 'Fără poză de data asta').expect(201);
  });
});

describe('Insignele pe tehnici la „Am gătit-o”', () => {
  it('bronz la primul succes; aceeași rețetă de două ori nu se numără de două ori', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const [t] = techniques;
    const recipeId = await createRecipe(author.token, { techniqueIds: [t.id] });

    const first = await cookOk(cook.token, recipeId).expect(201);
    expect(first.body.reward.badges).toEqual([{ id: expect.any(Number), name: `${t.name} – bronz` }]);

    const second = await cookOk(cook.token, recipeId).expect(201);
    expect(second.body.reward.badges).toEqual([]);

    const progress = (await api().get('/api/v1/users/me/progress').set(bearer(cook.token)).expect(200)).body.progress;
    expect(progress.techniques.find((x: { id: number }) => x.id === t.id).recipesCooked).toBe(1);
  });

  it('o rețetă cu două tehnici dă ambele insigne de bronz (Shakshuka: Înăbușire și Sotare)', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const [a, b] = techniques;
    const res = await cookOk(cook.token, await createRecipe(author.token, { techniqueIds: [a.id, b.id] })).expect(201);
    expect(res.body.reward.badges.map((x: { name: string }) => x.name).sort()).toEqual([`${a.name} – bronz`, `${b.name} – bronz`].sort());
  });
});

describe('Seed: Scenariul 1', () => {
  it('Shakshuka are „Am gătit-o” de la ioana (observația despre ouă, prima) și mihai, iar pasul 5 spune 8 minute', async () => {
    const recipe = await prisma.recipe.findFirstOrThrow({ where: { title: 'Shakshuka' }, include: { steps: { orderBy: { position: 'asc' } } } });
    expect(recipe.steps[4].text).toMatch(/8 minute/);
    expect(recipe.cookedCount).toBe(2);

    const res = await api().get(`/api/v1/recipes/${recipe.id}/cooked`).expect(200);
    expect(res.body.items.map((l: { author: { username: string } }) => l.author.username)).toEqual(['ioana', 'mihai']);
    expect(res.body.items[0].note).toMatch(/5 minute, nu la 8/);
    expect(res.body.items[0].photoUrl).toBeNull();

    // fără puncte din seed pentru jurnale, doar ajustarea de start
    const ioana = await prisma.user.findFirstOrThrow({ where: { username: 'ioana' } });
    expect(await prisma.pointTransaction.count({ where: { userId: ioana.id, sourceType: 'CookLog' } })).toBe(0);
  });
});

describe('Lista și ștergerea „Am gătit-o”', () => {
  it('lista e publică, are doar succesele vizibile, cele mai noi primele', async () => {
    const author = await registerUser();
    const c1 = await registerUser();
    const c2 = await registerUser();
    const recipeId = await createRecipe(author.token);
    await cookOk(c1.token, recipeId, 'primul').expect(201);
    await cookOk(c2.token, recipeId, 'al doilea').expect(201);
    await api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(c1.token)).field('outcome', 'FAILED').field('note', 'eșec, nu apare').expect(201);

    const res = await api().get(`/api/v1/recipes/${recipeId}/cooked`).expect(200);
    expect(res.body).toMatchObject({ page: 1, total: 2 });
    expect(res.body.items.map((l: { note: string }) => l.note)).toEqual(['al doilea', 'primul']);
    expect(res.body.items[0].author).toMatchObject({ id: c2.user.id, username: c2.user.username });
    expect(res.body.items[0].author.email).toBeUndefined();
  });

  it('ștergerea retrage punctele ambilor utilizatori și scade cookedCount', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token, { difficulty: 'HARD' });
    const { body } = await cookOk(cook.token, recipeId).expect(201);
    expect(await points(cook.user.id)).toBe(POINTS.cookedRecipe.HARD);

    await api().delete(`/api/v1/cooked/${body.cookLog.id}`).set(bearer(cook.token)).expect(204);
    expect(await points(cook.user.id)).toBe(0);
    expect(await points(author.user.id)).toBe(0);
    expect(await cookedCount(recipeId)).toBe(0);
    expect((await api().get(`/api/v1/recipes/${recipeId}/cooked`).expect(200)).body.total).toBe(0);
    await api().delete(`/api/v1/cooked/${body.cookLog.id}`).set(bearer(cook.token)).expect(404);

    // după ștergere, rețeta poate fi punctată din nou
    const again = await cookOk(cook.token, recipeId).expect(201);
    expect(again.body.reward.points).toBe(POINTS.cookedRecipe.HARD);
  });

  it('doar cel care a gătit poate șterge (403 pentru ceilalți, inclusiv autorul rețetei)', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    const { body } = await cookOk(cook.token, recipeId).expect(201);
    await api().delete(`/api/v1/cooked/${body.cookLog.id}`).set(bearer(author.token)).expect(403);
    await api().delete(`/api/v1/cooked/${body.cookLog.id}`).expect(401);
    expect(await cookedCount(recipeId)).toBe(1);
  });
});
