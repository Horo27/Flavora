import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser } from '../../test/helpers.js';
import { LIMITS, POINTS, RANKS, TECHNIQUE_BADGE_THRESHOLDS } from './rules.js';
import { award, checkTechniqueBadges, revokeBySource, type AwardInput } from './service.js';

let categoryId: number;
let ingredientId: number;
let technique: { id: number; name: string };

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
  technique = (await api().get('/api/v1/techniques')).body.items[0];
});

const give = (input: Omit<AwardInput, 'reason' | 'sourceType' | 'sourceId'> & Partial<AwardInput>) =>
  prisma.$transaction((tx) =>
    award(tx, { reason: 'ADMIN_ADJUSTMENT', sourceType: 'CookLog', sourceId: randomUUID(), ...input }),
  );

const ledgerSum = async (userId: string) =>
  (await prisma.pointTransaction.aggregate({ where: { userId, revokedAt: null }, _sum: { amount: true } }))._sum.amount ?? 0;

async function createRecipe(token: string, title = 'Rețetă cu tehnică') {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title, categoryId, servings: 2, prepMinutes: 15, difficulty: 'EASY', techniqueIds: [technique.id],
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

const cook = (recipeId: string, userId: string) =>
  prisma.cookLog.create({ data: { recipeId, userId, outcome: 'SUCCESS', note: 'test' } });

describe('Registrul de puncte (U12)', () => {
  it('award adaugă în registru, actualizează cache-ul și crește rangul la 100 de puncte', async () => {
    const { user } = await registerUser();

    const first = await give({ userId: user.id, amount: 60 });
    expect(first).toEqual({ points: 60, rank: 'INCEPATOR', rankChanged: false });

    const second = await give({ userId: user.id, amount: 40 });
    expect(second).toEqual({ points: 100, rank: 'AJUTOR_DE_BUCATAR', rankChanged: true });

    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.points).toBe(await ledgerSum(user.id));
    expect(row.rank).toBe('AJUTOR_DE_BUCATAR');
  });

  it('revokeBySource retrage punctele tuturor utilizatorilor sursei și poate coborî rangul', async () => {
    const { user: cook } = await registerUser();
    const { user: author } = await registerUser();
    await give({ userId: cook.id, amount: 95 });
    const sourceId = randomUUID();
    await give({ userId: cook.id, amount: 10, reason: 'COOKED_RECIPE', sourceId });
    await give({ userId: author.id, amount: 5, reason: 'RECIPE_COOKED_BY_OTHER', sourceId, grantedById: cook.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: cook.id } })).rank).toBe('AJUTOR_DE_BUCATAR');

    const affected = await prisma.$transaction((tx) => revokeBySource(tx, 'CookLog', sourceId));
    expect(affected.sort()).toEqual([cook.id, author.id].sort());

    const [c, a] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: cook.id } }),
      prisma.user.findUniqueOrThrow({ where: { id: author.id } }),
    ]);
    expect(c).toMatchObject({ points: 95, rank: 'INCEPATOR' });
    expect(a.points).toBe(0);
    expect(await prisma.pointTransaction.count({ where: { sourceId, revokedAt: null } })).toBe(0);

    // a doua retragere nu mai găsește nimic de retras
    expect(await prisma.$transaction((tx) => revokeBySource(tx, 'CookLog', sourceId))).toEqual([]);
  });

  it('după seed, punctele utilizatorilor demo sunt egale cu suma din registru', async () => {
    const demo = await prisma.user.findMany({ where: { email: { endsWith: '@demo.flavora.ro' } } });
    expect(demo.length).toBeGreaterThanOrEqual(6);
    for (const u of demo) expect(u.points, u.username).toBe(await ledgerSum(u.id));
    expect(demo.find((u) => u.username === 'ioana')).toMatchObject({ points: 950, rank: 'SOUS_CHEF' });
  });
});

describe('Insignele pe tehnici (U12)', () => {
  it('se acordă o singură dată și numără doar rețete distincte ale altora', async () => {
    const { token: authorToken } = await registerUser();
    const { token, user } = await registerUser();
    const recipeId = await createRecipe(authorToken);

    await cook(recipeId, user.id);
    const badges = await prisma.$transaction((tx) => checkTechniqueBadges(tx, user.id, [technique.id]));
    expect(badges).toEqual([expect.objectContaining({ name: `${technique.name} – bronz`, tier: 'BRONZE', techniqueId: technique.id })]);

    // aceeași rețetă a doua oară și o rețetă proprie nu cresc numărul și nu dau insigne noi
    await cook(recipeId, user.id);
    await cook(await createRecipe(token, 'Rețeta mea'), user.id);
    expect(await prisma.$transaction((tx) => checkTechniqueBadges(tx, user.id, [technique.id]))).toEqual([]);

    const progress = (await api().get('/api/v1/users/me/progress').set(bearer(token)).expect(200)).body.progress;
    const t = progress.techniques.find((x: { id: number }) => x.id === technique.id);
    expect(t.recipesCooked).toBe(1);
  });
});

describe('API gamification', () => {
  it('GET /gamification/rules întoarce regulile din rules.ts', async () => {
    const res = await api().get('/api/v1/gamification/rules').expect(200);
    expect(res.body).toEqual({
      points: POINTS,
      limits: LIMITS,
      ranks: RANKS,
      techniqueBadgeThresholds: TECHNIQUE_BADGE_THRESHOLDS,
    });
  });

  it('GET /users/me/progress cere autentificare', async () => {
    await api().get('/api/v1/users/me/progress').expect(401);
  });

  it('GET /users/me/progress: rangul următor, insignele și istoricul cu rețeta', async () => {
    const { token: authorToken } = await registerUser();
    const { token, user } = await registerUser();

    const empty = (await api().get('/api/v1/users/me/progress').set(bearer(token)).expect(200)).body.progress;
    expect(empty).toMatchObject({ points: 0, rank: 'INCEPATOR', rankLabel: 'Începător', transactions: [] });
    expect(empty.nextRank).toMatchObject({ rank: 'AJUTOR_DE_BUCATAR', label: 'Ajutor de bucătar', minPoints: 100, pointsToGo: 100 });
    expect(empty.nextRank.unlocks).toEqual(expect.any(String));

    const recipeId = await createRecipe(authorToken, 'Rețetă pentru progres');
    const log = await cook(recipeId, user.id);
    await prisma.$transaction(async (tx) => {
      await award(tx, { userId: user.id, amount: 10, reason: 'COOKED_RECIPE', sourceType: 'CookLog', sourceId: log.id });
      await checkTechniqueBadges(tx, user.id, [technique.id]);
    });

    const p = (await api().get('/api/v1/users/me/progress').set(bearer(token)).expect(200)).body.progress;
    expect(p).toMatchObject({ points: 10, rank: 'INCEPATOR' });
    expect(p.nextRank.pointsToGo).toBe(90);

    const t = p.techniques.find((x: { id: number }) => x.id === technique.id);
    expect(t.recipesCooked).toBe(1);
    expect(t.tiers.map((b: { tier: string }) => b.tier)).toEqual(['BRONZE', 'SILVER', 'GOLD']);
    expect(t.tiers[0].awardedAt).not.toBeNull();
    expect(t.tiers[1]).toMatchObject({ threshold: TECHNIQUE_BADGE_THRESHOLDS.SILVER, awardedAt: null });

    expect(p.transactions).toEqual([
      expect.objectContaining({ amount: 10, reason: 'COOKED_RECIPE', revoked: false, recipe: { id: recipeId, title: 'Rețetă pentru progres' } }),
    ]);
  });

  it('GET /users/me/progress: punctele retrase apar în istoric ca retrase', async () => {
    const { token, user } = await registerUser();
    const sourceId = randomUUID();
    await give({ userId: user.id, amount: 15, reason: 'USEFUL_TIP', sourceType: 'HelpAnswer', sourceId });
    await prisma.$transaction((tx) => revokeBySource(tx, 'HelpAnswer', sourceId));

    const p = (await api().get('/api/v1/users/me/progress').set(bearer(token)).expect(200)).body.progress;
    expect(p.points).toBe(0);
    expect(p.transactions).toEqual([expect.objectContaining({ amount: 15, revoked: true, recipe: null })]);
  });

  it('la ultimul rang nu există rang următor', async () => {
    const { token, user } = await registerUser();
    await give({ userId: user.id, amount: 2000 });
    const p = (await api().get('/api/v1/users/me/progress').set(bearer(token)).expect(200)).body.progress;
    expect(p).toMatchObject({ rank: 'BUCATAR_SEF', nextRank: null });
  });
});
