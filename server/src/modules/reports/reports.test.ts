import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { RANKS, REPORT_PRIORITY } from '../gamification/rules.js';
import { award } from '../gamification/service.js';
import { resolveTarget } from './targets.js';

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
      title: 'Rețetă raportată', description: 'Descrierea rețetei', categoryId, servings: 2, prepMinutes: 20, difficulty: 'EASY',
      techniqueIds: [], visibility, ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe as { id: string; shareToken: string | null };
}

type Body = Record<string, unknown>;
const report = (token: string, body: Body) => api().post('/api/v1/reports').set(bearer(token)).send(body);
const priorityOf = async (id: string) => (await prisma.report.findUniqueOrThrow({ where: { id } })).priority;

/** Ridică utilizatorul la un rang, prin registrul de puncte. */
async function promote(userId: string, rank: (typeof RANKS)[number]['rank']) {
  const minPoints = RANKS.find((r) => r.rank === rank)!.minPoints;
  await prisma.$transaction((tx) => award(tx, { userId, amount: minPoints, reason: 'ADMIN_ADJUSTMENT', sourceType: 'Seed', sourceId: userId }));
}

/** O rețetă cu câte un conținut de fiecare tip, al lui `other`. */
async function contentOnRecipe() {
  const author = await registerUser();
  const other = await registerUser();
  const recipe = await createRecipe(author.token);
  const cookLog = (
    await api().post(`/api/v1/recipes/${recipe.id}/cooked`).set(bearer(other.token)).field('outcome', 'SUCCESS').field('note', 'A ieșit')
      .attach('image', TINY_PNG, { filename: 'p.png', contentType: 'image/png' }).expect(201)
  ).body.cookLog;
  const comment = (await api().post(`/api/v1/recipes/${recipe.id}/comments`).set(bearer(other.token)).send({ text: 'Comentariu' }).expect(201)).body.comment;
  const help = (
    await api().post(`/api/v1/recipes/${recipe.id}/help`).set(bearer(other.token)).field('description', 'Nu îmi iese deloc aluatul').expect(201)
  ).body.helpRequest;
  const answer = (await api().post(`/api/v1/help/${help.id}/answers`).set(bearer(other.token)).send({ text: 'Mai multă făină' }).expect(201)).body.answer;
  return { author, other, recipe, cookLog, comment, help, answer };
}

describe('Raportarea (U16) și prioritatea (M1)', () => {
  it('prioritatea după motiv, cu bonusul de rang Bucătar', async () => {
    const author = await registerUser();
    const novice = await registerUser();
    const cook = await registerUser();
    await promote(cook.user.id, 'BUCATAR');
    const { id } = await createRecipe(author.token);

    const r1 = await report(novice.token, { targetType: 'RECIPE', targetId: id, reason: 'FOOD_SAFETY' }).expect(201);
    expect(r1.body.report).toMatchObject({ targetType: 'RECIPE', targetId: id, reason: 'FOOD_SAFETY', status: 'OPEN', details: null });
    expect(await priorityOf(r1.body.report.id)).toBe(100);

    const r2 = await report(cook.token, { targetType: 'RECIPE', targetId: id, reason: 'SPAM', details: '  Reclamă  ' }).expect(201);
    expect(r2.body.report.details).toBe('Reclamă');
    expect(await priorityOf(r2.body.report.id)).toBe(REPORT_PRIORITY.reason.SPAM + REPORT_PRIORITY.trustedReporterBonus);
  });

  it('la „Altceva” detaliile sunt obligatorii; motiv sau tip invalid → 400', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const { id } = await createRecipe(author.token);

    await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'OTHER' }).expect(400);
    await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'OTHER', details: '   ' }).expect(400);
    await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'NU_EXISTA' }).expect(400);
    await report(me.token, { targetType: 'PIZZA', targetId: id, reason: 'SPAM' }).expect(400);
    await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'SPAM', details: 'a'.repeat(1001) }).expect(400);
    const ok = await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'OTHER', details: 'Pozele nu sunt ale autorului' }).expect(201);
    expect(await priorityOf(ok.body.report.id)).toBe(REPORT_PRIORITY.reason.OTHER);
  });

  it('o singură raportare deschisă pe aceeași țintă (409); după închidere se poate raporta din nou', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const { id } = await createRecipe(author.token);
    const first = await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'SPAM' }).expect(201);

    const dup = await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'ABUSE' }).expect(409);
    expect(dup.body.error.message).toBe('Ai raportat deja acest conținut');
    await report((await registerUser()).token, { targetType: 'RECIPE', targetId: id, reason: 'SPAM' }).expect(201); // alt raportor

    await prisma.report.update({ where: { id: first.body.report.id }, data: { status: 'DISMISSED', resolvedAt: new Date() } });
    await report(me.token, { targetType: 'RECIPE', targetId: id, reason: 'SPAM' }).expect(201);
  });

  it('raportări simultane identice: doar una trece', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const { id } = await createRecipe(author.token);
    const body = { targetType: 'RECIPE', targetId: id, reason: 'SPAM' };
    const statuses = (await Promise.all([report(me.token, body), report(me.token, body), report(me.token, body)])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409, 409]);
  });

  it('nu îți poți raporta propriul conținut sau propriul cont (400)', async () => {
    const { author, other, recipe, comment } = await contentOnRecipe();
    await report(author.token, { targetType: 'RECIPE', targetId: recipe.id, reason: 'SPAM' }).expect(400);
    await report(other.token, { targetType: 'COMMENT', targetId: comment.id, reason: 'SPAM' }).expect(400);
    const own = await report(other.token, { targetType: 'USER', targetId: other.user.id, reason: 'SPAM' }).expect(400);
    expect(own.body.error.message).toBe('Nu îți poți raporta propriul cont');
  });

  it('se pot raporta toate tipurile de conținut și profilurile', async () => {
    const { author, other, cookLog, comment, help, answer } = await contentOnRecipe();
    for (const [targetType, targetId] of [
      ['COOK_LOG', cookLog.id], ['COMMENT', comment.id], ['HELP_REQUEST', help.id], ['HELP_ANSWER', answer.id], ['USER', other.user.id],
    ]) {
      await report(author.token, { targetType, targetId, reason: 'ABUSE' }).expect(201);
    }
    expect(await prisma.report.count({ where: { reporterId: author.user.id } })).toBe(5);
  });

  it('ținta inexistentă → 404; fără cont → 401', async () => {
    const me = await registerUser();
    const missing = '00000000-0000-0000-0000-000000000000';
    for (const targetType of ['RECIPE', 'COOK_LOG', 'COMMENT', 'HELP_REQUEST', 'HELP_ANSWER', 'USER']) {
      await report(me.token, { targetType, targetId: missing, reason: 'SPAM' }).expect(404);
    }
    await api().post('/api/v1/reports').send({ targetType: 'USER', targetId: me.user.id, reason: 'SPAM' }).expect(401);
  });

  it('conținutul pe care raportorul nu-l vede e refuzat (404): rețetă privată, nelistată fără link, ascuns sau șters', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const priv = await createRecipe(author.token, 'PRIVATE');
    const unlisted = await createRecipe(author.token, 'UNLISTED');
    await report(me.token, { targetType: 'RECIPE', targetId: priv.id, reason: 'SPAM' }).expect(404);
    await report(me.token, { targetType: 'RECIPE', targetId: unlisted.id, reason: 'SPAM' }).expect(404);
    await report(me.token, { targetType: 'RECIPE', targetId: unlisted.id, reason: 'SPAM', share: unlisted.shareToken }).expect(201);

    const { comment, answer } = await contentOnRecipe();
    await prisma.comment.update({ where: { id: comment.id }, data: { status: 'HIDDEN' } });
    await report(me.token, { targetType: 'COMMENT', targetId: comment.id, reason: 'SPAM' }).expect(404);
    await prisma.helpRequest.update({ where: { id: answer.helpRequestId }, data: { status: 'HIDDEN' } });
    await report(me.token, { targetType: 'HELP_ANSWER', targetId: answer.id, reason: 'SPAM' }).expect(404);
  });

  it('conținutul unei rețete șterse sau ascunse nu se mai poate raporta', async () => {
    const { author, recipe, cookLog } = await contentOnRecipe();
    const me = await registerUser();
    await prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } });
    await report(me.token, { targetType: 'COOK_LOG', targetId: cookLog.id, reason: 'SPAM' }).expect(404);
    await prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'VISIBLE' } });
    await api().delete(`/api/v1/recipes/${recipe.id}`).set(bearer(author.token)).expect(204);
    await report(me.token, { targetType: 'COOK_LOG', targetId: cookLog.id, reason: 'SPAM' }).expect(404);
  });
});

describe('resolveTarget', () => {
  it('întoarce autorul, rețeta, statusul și previzualizarea pentru fiecare tip', async () => {
    const { other, recipe, cookLog, comment, help, answer } = await contentOnRecipe();
    const base = `/recipes/${recipe.id}`;

    expect(await resolveTarget(prisma, 'RECIPE', recipe.id)).toMatchObject({
      status: 'VISIBLE', recipe: { id: recipe.id },
      preview: { title: 'Rețetă raportată', text: 'Descrierea rețetei', link: base },
    });
    expect(await resolveTarget(prisma, 'COOK_LOG', cookLog.id)).toMatchObject({
      authorId: other.user.id, status: 'VISIBLE', recipe: { id: recipe.id },
      preview: { title: 'Rețetă raportată', text: 'A ieșit', author: { id: other.user.id }, link: `${base}?tab=gatit` },
    });
    expect((await resolveTarget(prisma, 'COOK_LOG', cookLog.id))!.preview.photoUrl).toMatch(/\/uploads\/cooked\//);
    expect(await resolveTarget(prisma, 'COMMENT', comment.id)).toMatchObject({ preview: { text: 'Comentariu', link: `${base}?tab=comentarii` } });
    expect(await resolveTarget(prisma, 'HELP_REQUEST', help.id)).toMatchObject({ preview: { text: 'Nu îmi iese deloc aluatul', link: `${base}?tab=ajutor` } });
    expect(await resolveTarget(prisma, 'HELP_ANSWER', answer.id)).toMatchObject({
      parentStatus: 'VISIBLE', preview: { text: 'Mai multă făină', link: `${base}?tab=ajutor` },
    });
    expect(await resolveTarget(prisma, 'USER', other.user.id)).toMatchObject({
      authorId: other.user.id, status: null, recipe: null, preview: { link: `/u/${other.user.username}` },
    });
    expect(await resolveTarget(prisma, 'COMMENT', '00000000-0000-0000-0000-000000000000')).toBeNull();
  });

  it('la rețetele „doar cu link”, linkul pentru moderator are token-ul', async () => {
    const author = await registerUser();
    const unlisted = await createRecipe(author.token, 'UNLISTED');
    const target = await resolveTarget(prisma, 'RECIPE', unlisted.id);
    expect(target!.preview.link).toBe(`/recipes/${unlisted.id}?share=${unlisted.shareToken}`);
  });
});
