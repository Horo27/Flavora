import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { LIMITS, POINTS } from '../gamification/rules.js';
import { award } from '../gamification/service.js';
import { notify } from './service.js';

let categoryId: number;
let ingredientId: number;
let techniqueId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
  techniqueId = (await api().get('/api/v1/techniques')).body.items[0].id;
});

const png = { filename: 'poza.png', contentType: 'image/png' };

async function createRecipe(token: string, opts: { title?: string; techniqueIds?: number[] } = {}) {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title: opts.title ?? 'Supă de notificări', categoryId, servings: 2, prepMinutes: 20, difficulty: 'EASY', visibility: 'PUBLIC',
      techniqueIds: opts.techniqueIds ?? [], ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

const comment = (token: string, recipeId: string, text: string) =>
  api().post(`/api/v1/recipes/${recipeId}/comments`).set(bearer(token)).send({ text });
const askHelp = (token: string, recipeId: string, description = 'Smântâna s-a brânzit în supă') =>
  api().post(`/api/v1/recipes/${recipeId}/help`).set(bearer(token)).field('description', description);
const answer = (token: string, requestId: string, text = 'Călește smântâna cu supă fierbinte, treptat.') =>
  api().post(`/api/v1/help/${requestId}/answers`).set(bearer(token)).send({ text });
const markUseful = (token: string, answerId: string) => api().post(`/api/v1/answers/${answerId}/useful`).set(bearer(token));
const cookOk = (token: string, recipeId: string) =>
  api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(token)).field('outcome', 'SUCCESS').attach('image', TINY_PNG, png);

const notificationsOf = (userId: string) => prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

describe('Notificări la acțiunile altora (U15)', () => {
  it('comentariu nou: autorul rețetei află, cu un fragment și linkul spre tabul Comentarii; propriul comentariu nu notifică', async () => {
    const author = await registerUser({ displayName: 'Ana Autoarea' });
    const fan = await registerUser({ displayName: 'Mihai Fanul' });
    const recipeId = await createRecipe(author.token, { title: 'Ciorbă de perișoare' });

    await comment(fan.token, recipeId, 'Foarte bună!\n\nAm pus și leuștean, a ieșit și mai bine decât mă așteptam, o recomand tuturor celor care o încearcă.').expect(201);
    await comment(author.token, recipeId, 'Mulțumesc!').expect(201);

    const [n, ...rest] = await notificationsOf(author.user.id);
    expect(rest).toHaveLength(0);
    expect(n).toMatchObject({ type: 'COMMENT', link: `/recipes/${recipeId}?tab=comentarii`, readAt: null });
    expect(n.message).toMatch(/^Mihai Fanul a comentat la rețeta ta „Ciorbă de perișoare”: „Foarte bună! Am pus și leuștean/);
    expect(n.message).toMatch(/…”$/); // fragmentul e tăiat
    expect(await notificationsOf(fan.user.id)).toHaveLength(0);
  });

  it('cerere de ajutor (directă sau din „Nu a ieșit”) → autorul rețetei; răspuns → cel care a cerut', async () => {
    const author = await registerUser();
    const asker = await registerUser({ displayName: 'Ioana' });
    const helper = await registerUser({ displayName: 'Radu' });
    const recipeId = await createRecipe(author.token, { title: 'Cozonac' });

    const requestId = (await askHelp(asker.token, recipeId, 'Aluatul nu a crescut deloc').expect(201)).body.helpRequest.id as string;
    const failed = await api()
      .post(`/api/v1/recipes/${recipeId}/cooked`)
      .set(bearer(asker.token))
      .field('outcome', 'FAILED')
      .field('note', 'S-a ars deasupra și a rămas crud în mijloc')
      .expect(201);
    await askHelp(author.token, recipeId, 'Propria cerere, fără notificare').expect(201);

    const toAuthor = await notificationsOf(author.user.id);
    expect(toAuthor.map((n) => [n.type, n.link])).toEqual([
      ['HELP_REQUEST', `/recipes/${recipeId}?tab=ajutor&cerere=${requestId}`],
      ['HELP_REQUEST', `/recipes/${recipeId}?tab=ajutor&cerere=${failed.body.helpRequestId}`],
    ]);
    expect(toAuthor[0].message).toBe('Ioana cere ajutor la rețeta ta „Cozonac”: „Aluatul nu a crescut deloc”');
    expect(toAuthor[1].message).toMatch(/„S-a ars deasupra/);

    await answer(helper.token, requestId, 'Pune aluatul la loc cald, ferit de curent.').expect(201);
    await answer(asker.token, requestId, 'Mulțumesc, încerc din nou mâine.').expect(201);
    const toAsker = await notificationsOf(asker.user.id);
    expect(toAsker).toHaveLength(1);
    expect(toAsker[0]).toMatchObject({
      type: 'HELP_ANSWER',
      message: 'Radu ți-a răspuns la cererea de ajutor de pe rețeta „Cozonac”: „Pune aluatul la loc cald, ferit de curent.”',
      link: `/recipes/${recipeId}?tab=ajutor&cerere=${requestId}`,
    });
  });

  it('sfat util: cel care a răspuns află, cu punctele; peste limita lunară, fără puncte în mesaj', async () => {
    const author = await registerUser({ displayName: 'Ana' });
    const asker = await registerUser();
    const helper = await registerUser();
    const recipeId = await createRecipe(author.token, { title: 'Tartă' });

    for (let i = 0; i <= LIMITS.usefulTipsSamePairPerMonth; i++) {
      const requestId = (await askHelp(asker.token, recipeId, `Problema numărul ${i + 1} cu tarta`).expect(201)).body.helpRequest.id;
      const answerId = (await answer(helper.token, requestId).expect(201)).body.answer.id;
      await markUseful(author.token, answerId).expect(200);
    }

    const tips = (await notificationsOf(helper.user.id)).filter((n) => n.type === 'USEFUL_TIP');
    expect(tips).toHaveLength(LIMITS.usefulTipsSamePairPerMonth + 1);
    expect(tips[0].message).toBe(`Ana a marcat răspunsul tău de pe rețeta „Tartă” ca sfat util; acum e fixat pe rețetă. Ai primit ${POINTS.usefulTip} puncte.`);
    expect(tips.at(-1)!.message).toBe('Ana a marcat răspunsul tău de pe rețeta „Tartă” ca sfat util; acum e fixat pe rețetă.');
    expect(tips[0].link).toMatch(new RegExp(`^/recipes/${recipeId}\\?tab=ajutor&cerere=`));
  });

  it('insignă nouă și rang nou, cu link spre Progres; punctele de start din seed nu anunță un rang', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    // aproape de Ajutor de bucătar (100), fără notificare: sourceType 'Seed'
    await prisma.$transaction((tx) => award(tx, { userId: cook.user.id, amount: 95, reason: 'ADMIN_ADJUSTMENT', sourceType: 'Seed', sourceId: cook.user.id }));
    expect(await notificationsOf(cook.user.id)).toHaveLength(0);

    const recipeId = await createRecipe(author.token, { techniqueIds: [techniqueId] });
    const res = await cookOk(cook.token, recipeId).expect(201);
    expect(res.body.reward.rankUp).toMatchObject({ rank: 'AJUTOR_DE_BUCATAR' });

    const got = await notificationsOf(cook.user.id);
    expect(got.map((n) => n.type).sort()).toEqual(['BADGE', 'RANK_UP']);
    const rank = got.find((n) => n.type === 'RANK_UP')!;
    expect(rank).toMatchObject({ link: '/profil?tab=progres' });
    expect(rank.message).toBe('Ai ajuns la rangul Ajutor de bucătar! Poți răspunde la cereri de ajutor cu fotografii.');
    const badge = got.find((n) => n.type === 'BADGE')!;
    expect(badge.message).toBe(`Ai primit insigna „${res.body.reward.badges[0].name}”.`);

    // a doua oară: nicio insignă nouă, niciun rang nou
    await cookOk(cook.token, await createRecipe(author.token)).expect(201);
    expect(await notificationsOf(cook.user.id)).toHaveLength(2);
  });

  it('notify sare peste cel care a acționat și peste conturile șterse', async () => {
    const a = await registerUser();
    const b = await registerUser();
    await prisma.user.update({ where: { id: b.user.id }, data: { deletedAt: new Date() } });
    await prisma.$transaction((tx) =>
      notify(
        tx,
        [
          { userId: a.user.id, type: 'COMMENT', message: 'pentru a' },
          { userId: b.user.id, type: 'COMMENT', message: 'pentru b' },
        ],
        a.user.id,
      ),
    );
    expect(await prisma.notification.count({ where: { userId: { in: [a.user.id, b.user.id] } } })).toBe(0);
  });
});

describe('Citirea notificărilor (U15)', () => {
  async function inbox(n: number) {
    const user = await registerUser();
    await prisma.$transaction((tx) =>
      notify(tx, Array.from({ length: n }, (_, i) => ({ userId: user.user.id, type: 'COMMENT' as const, message: `Notificarea ${i + 1}`, link: `/recipes/x${i}` }))),
    );
    // ordinea după createdAt: le distanțăm explicit
    const rows = await prisma.notification.findMany({ where: { userId: user.user.id }, orderBy: { message: 'asc' } });
    await Promise.all(rows.map((r, i) => prisma.notification.update({ where: { id: r.id }, data: { createdAt: new Date(Date.now() - (n - i) * 60_000) } })));
    return user;
  }

  it('listează paginat, cele mai noi primele, cu numărul de necitite; doar ale tale', async () => {
    const user = await inbox(3);
    const other = await inbox(1);

    const res = await api().get('/api/v1/notifications?pageSize=2').set(bearer(user.token)).expect(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 2, total: 3, unreadCount: 3 });
    expect(res.body.items.map((n: { message: string }) => n.message)).toEqual(['Notificarea 3', 'Notificarea 2']);
    expect(res.body.items[0]).toEqual({
      id: expect.any(String), type: 'COMMENT', message: 'Notificarea 3', link: '/recipes/x2', read: false, createdAt: expect.any(String),
    });
    expect((await api().get('/api/v1/notifications').set(bearer(other.token)).expect(200)).body.total).toBe(1);
    await api().get('/api/v1/notifications').expect(401);
    await api().get('/api/v1/notifications/unread-count').expect(401);
  });

  it('marchează ca citite unele sau toate; id-urile altora sunt ignorate; ?unread=true', async () => {
    const user = await inbox(3);
    const other = await inbox(1);
    const ids = (await api().get('/api/v1/notifications').set(bearer(user.token))).body.items.map((n: { id: string }) => n.id);
    const otherId = (await api().get('/api/v1/notifications').set(bearer(other.token))).body.items[0].id;

    const res = await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({ ids: [ids[0], otherId] }).expect(200);
    expect(res.body).toEqual({ unreadCount: 2 });
    expect((await api().get('/api/v1/notifications/unread-count').set(bearer(other.token))).body).toEqual({ unreadCount: 1 });

    const unread = await api().get('/api/v1/notifications?unread=true').set(bearer(user.token)).expect(200);
    expect(unread.body.items.map((n: { id: string }) => n.id)).toEqual(ids.slice(1));

    // idempotent: data citirii nu se schimbă
    const readAt = (await prisma.notification.findUniqueOrThrow({ where: { id: ids[0] } })).readAt;
    await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({ ids: [ids[0]] }).expect(200);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: ids[0] } })).readAt).toEqual(readAt);

    expect((await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({}).expect(200)).body).toEqual({ unreadCount: 0 });
    expect((await api().get('/api/v1/notifications').set(bearer(user.token))).body.items.every((n: { read: boolean }) => n.read)).toBe(true);

    await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({ ids: ['nu-e-uuid'] }).expect(400);
    await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({ ids: [] }).expect(400);
  });

  it('un cont suspendat își poate citi și marca notificările', async () => {
    const user = await inbox(1);
    await prisma.user.update({ where: { id: user.user.id }, data: { suspendedUntil: new Date(Date.now() + 86_400_000) } });
    await api().get('/api/v1/notifications').set(bearer(user.token)).expect(200);
    expect((await api().post('/api/v1/notifications/read').set(bearer(user.token)).send({}).expect(200)).body).toEqual({ unreadCount: 0 });
  });
});
