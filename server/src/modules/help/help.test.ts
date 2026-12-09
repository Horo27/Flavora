import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { UPLOADS_DIR } from '../../lib/storage/index.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { LIMITS, POINTS } from '../gamification/rules.js';

let categoryId: number;
let ingredientId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
});

const png = { filename: 'poza.png', contentType: 'image/png' };

async function createRecipe(token: string, opts: { difficulty?: string; visibility?: string } = {}) {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title: 'Ciorbă de test', categoryId, servings: 4, prepMinutes: 60, difficulty: opts.difficulty ?? 'MEDIUM',
      visibility: opts.visibility ?? 'PUBLIC', techniqueIds: [],
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

const askHelp = (token: string, recipeId: string, description = 'Smântâna s-a brânzit în ciorbă') =>
  api().post(`/api/v1/recipes/${recipeId}/help`).set(bearer(token)).field('description', description);

const answer = (token: string, helpRequestId: string, text = 'Călește smântâna cu supă fierbinte, treptat.') =>
  api().post(`/api/v1/help/${helpRequestId}/answers`).set(bearer(token)).send({ text });

const markUseful = (token: string, answerId: string) => api().post(`/api/v1/answers/${answerId}/useful`).set(bearer(token));

const points = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).points;

/** O rețetă, o cerere de ajutor și un răspuns, de la trei utilizatori diferiți. */
async function scene() {
  const author = await registerUser();
  const asker = await registerUser();
  const helper = await registerUser();
  const recipeId = await createRecipe(author.token);
  const requestId = (await askHelp(asker.token, recipeId).expect(201)).body.helpRequest.id as string;
  const answerId = (await answer(helper.token, requestId).expect(201)).body.answer.id as string;
  return { author, asker, helper, recipeId, requestId, answerId };
}

describe('Cereri de ajutor (U10)', () => {
  it('creează o cerere directă, cu sau fără poză, și o listează', async () => {
    const author = await registerUser();
    const asker = await registerUser();
    const recipeId = await createRecipe(author.token);

    const withPhoto = await askHelp(asker.token, recipeId, 'Aluatul nu a crescut deloc').attach('image', TINY_PNG, png).expect(201);
    expect(withPhoto.body.helpRequest).toMatchObject({ description: 'Aluatul nu a crescut deloc', fromFailedCook: false, answers: [] });
    expect(withPhoto.body.helpRequest.photoUrl).toMatch(/\/uploads\/help\//);
    await askHelp(asker.token, recipeId, 'A doua problemă, fără poză').expect(201);

    const list = await api().get(`/api/v1/recipes/${recipeId}/help`).expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items.map((r: { description: string }) => r.description)).toEqual(['A doua problemă, fără poză', 'Aluatul nu a crescut deloc']);
    expect(list.body.items[0].author).toMatchObject({ id: asker.user.id });
    expect(list.body.items[0].author.email).toBeUndefined();
  });

  it('validează cererea: descriere de cel puțin 10 caractere, imagine validă, autentificare', async () => {
    const author = await registerUser();
    const asker = await registerUser();
    const recipeId = await createRecipe(author.token);
    const short = await askHelp(asker.token, recipeId, 'scurt').expect(400);
    expect(short.body.error.details.description[0]).toMatch(/10 caractere/);
    await askHelp(asker.token, recipeId).attach('image', Buffer.from('nu e imagine'), png).expect(400);
    await api().post(`/api/v1/recipes/${recipeId}/help`).field('description', 'Fără autentificare aici').expect(401);
    await askHelp(asker.token, await createRecipe(author.token, { visibility: 'PRIVATE' })).expect(404);
    expect(await prisma.helpRequest.count({ where: { recipeId } })).toBe(0);
  });

  it('cererea din „Nu a ieșit” apare cu fromFailedCook', async () => {
    const author = await registerUser();
    const cook = await registerUser();
    const recipeId = await createRecipe(author.token);
    await api()
      .post(`/api/v1/recipes/${recipeId}/cooked`)
      .set(bearer(cook.token))
      .field('outcome', 'FAILED')
      .field('note', 'S-a brânzit smântâna')
      .attach('image', TINY_PNG, png)
      .expect(201);
    const [request] = (await api().get(`/api/v1/recipes/${recipeId}/help`).expect(200)).body.items;
    expect(request).toMatchObject({ description: 'S-a brânzit smântâna', fromFailedCook: true });
    expect(request.photoUrl).toMatch(/\/uploads\/cooked\//);
  });

  it('răspunsurile: oricine logat răspunde, minimum 3 caractere; sfaturile utile primele, apoi de la vechi la nou', async () => {
    const { author, asker, helper, recipeId, requestId, answerId: first } = await scene();
    const second = (await answer(asker.token, requestId, 'Mulțumesc, încerc!').expect(201)).body.answer.id;
    const third = (await answer(author.token, requestId, 'Și eu pun puțin oțet la final.').expect(201)).body.answer.id;
    await answer(helper.token, requestId, 'ok').expect(400);
    await api().post(`/api/v1/help/${requestId}/answers`).send({ text: 'fără cont' }).expect(401);
    await answer(helper.token, '00000000-0000-0000-0000-000000000000').expect(404);

    let [request] = (await api().get(`/api/v1/recipes/${recipeId}/help`).expect(200)).body.items;
    expect(request.answers.map((a: { id: string }) => a.id)).toEqual([first, second, third]);

    await markUseful(author.token, second).expect(200);
    [request] = (await api().get(`/api/v1/recipes/${recipeId}/help`).expect(200)).body.items;
    expect(request.answers.map((a: { id: string }) => a.id)).toEqual([second, first, third]);
    expect(request.answers[0]).toMatchObject({ isUsefulTip: true, author: { id: asker.user.id } });
    expect(request.answers[0].markedUsefulAt).not.toBeNull();
  });
});

describe('Sfat util (U11)', () => {
  it('doar autorul rețetei marchează (403); nu își poate marca propriul răspuns (400)', async () => {
    const { author, asker, helper, requestId, answerId } = await scene();
    await markUseful(asker.token, answerId).expect(403);
    await markUseful(helper.token, answerId).expect(403);
    await api().post(`/api/v1/answers/${answerId}/useful`).expect(401);

    const own = (await answer(author.token, requestId, 'Răspunsul autorului').expect(201)).body.answer.id;
    const res = await markUseful(author.token, own).expect(400);
    expect(res.body.error.message).toMatch(/propriul răspuns/);
    await markUseful(author.token, '00000000-0000-0000-0000-000000000000').expect(404);
  });

  it('marcarea dă +15; a doua marcare a aceluiași răspuns nu mai dă nimic', async () => {
    const { author, helper, answerId } = await scene();
    const first = await markUseful(author.token, answerId).expect(200);
    expect(first.body).toMatchObject({ pointsAwarded: POINTS.usefulTip, limitReached: false, alreadyMarked: false, answer: { id: answerId, isUsefulTip: true } });
    expect(await points(helper.user.id)).toBe(POINTS.usefulTip);

    const tx = await prisma.pointTransaction.findFirstOrThrow({ where: { userId: helper.user.id } });
    expect(tx).toMatchObject({ reason: 'USEFUL_TIP', sourceType: 'HelpAnswer', sourceId: answerId, grantedById: author.user.id });

    const again = await markUseful(author.token, answerId).expect(200);
    expect(again.body).toMatchObject({ pointsAwarded: 0, limitReached: false, alreadyMarked: true });
    expect(await points(helper.user.id)).toBe(POINTS.usefulTip);
  });

  it(`al ${LIMITS.usefulTipsSamePairPerMonth + 1}-lea sfat util de la același autor în aceeași lună: fixat, dar fără puncte`, async () => {
    const { author, asker, helper, recipeId } = await scene();
    const tip = async (i: number) => {
      const requestId = (await askHelp(asker.token, recipeId, `Problema numărul ${i}, altă cerere`).expect(201)).body.helpRequest.id;
      const answerId = (await answer(helper.token, requestId, `Sfatul numărul ${i}`).expect(201)).body.answer.id;
      return (await markUseful(author.token, answerId).expect(200)).body;
    };
    for (let i = 1; i <= LIMITS.usefulTipsSamePairPerMonth; i++) {
      expect(await tip(i)).toMatchObject({ pointsAwarded: POINTS.usefulTip, limitReached: false });
    }
    const over = await tip(LIMITS.usefulTipsSamePairPerMonth + 1);
    expect(over).toMatchObject({ pointsAwarded: 0, limitReached: true, alreadyMarked: false, answer: { isUsefulTip: true } });
    expect(await points(helper.user.id)).toBe(LIMITS.usefulTipsSamePairPerMonth * POINTS.usefulTip);

    // fixat pe rețetă: cele mai recente 3, primul fiind cel de peste limită
    const recipe = (await api().get(`/api/v1/recipes/${recipeId}`).expect(200)).body.recipe;
    expect(recipe.usefulTips.map((t: { text: string }) => t.text)).toEqual(['Sfatul numărul 4', 'Sfatul numărul 3', 'Sfatul numărul 2']);

    // alt autor de rețetă → altă pereche: primește în continuare puncte
    const otherAuthor = await registerUser();
    const otherRecipe = await createRecipe(otherAuthor.token);
    const requestId = (await askHelp(asker.token, otherRecipe).expect(201)).body.helpRequest.id;
    const answerId = (await answer(helper.token, requestId).expect(201)).body.answer.id;
    expect((await markUseful(otherAuthor.token, answerId).expect(200)).body).toMatchObject({ pointsAwarded: POINTS.usefulTip, limitReached: false });
    expect(await points(helper.user.id)).toBe((LIMITS.usefulTipsSamePairPerMonth + 1) * POINTS.usefulTip);
  });

  it('limita se socotește pe luna calendaristică: sfaturile de luna trecută nu contează', async () => {
    const { author, asker, helper, recipeId } = await scene();
    for (let i = 0; i < LIMITS.usefulTipsSamePairPerMonth; i++) {
      const requestId = (await askHelp(asker.token, recipeId, `Cerere veche numărul ${i}`).expect(201)).body.helpRequest.id;
      const answerId = (await answer(helper.token, requestId).expect(201)).body.answer.id;
      await markUseful(author.token, answerId).expect(200);
    }
    const lastMonth = new Date();
    lastMonth.setUTCDate(1);
    lastMonth.setUTCDate(0); // ultima zi a lunii trecute, în UTC: cu siguranță înainte de 1 ale lunii, ora României
    lastMonth.setUTCHours(12);
    await prisma.pointTransaction.updateMany({ where: { userId: helper.user.id }, data: { createdAt: lastMonth } });

    const requestId = (await askHelp(asker.token, recipeId, 'Cerere nouă, luna asta').expect(201)).body.helpRequest.id;
    const answerId = (await answer(helper.token, requestId).expect(201)).body.answer.id;
    expect((await markUseful(author.token, answerId).expect(200)).body).toMatchObject({ pointsAwarded: POINTS.usefulTip, limitReached: false });
  });
});

describe('Rețeta: sfaturile fixate și numărul de cereri', () => {
  it('detaliul rețetei are usefulTips și helpRequestsCount', async () => {
    const { author, helper, recipeId, answerId } = await scene();
    let recipe = (await api().get(`/api/v1/recipes/${recipeId}`).expect(200)).body.recipe;
    expect(recipe).toMatchObject({ usefulTips: [], helpRequestsCount: 1 });

    await markUseful(author.token, answerId).expect(200);
    recipe = (await api().get(`/api/v1/recipes/${recipeId}`).expect(200)).body.recipe;
    expect(recipe.usefulTips).toEqual([
      { id: answerId, text: 'Călește smântâna cu supă fierbinte, treptat.', author: expect.objectContaining({ id: helper.user.id }), markedUsefulAt: expect.any(String) },
    ]);

    // editarea rețetei de către autor (Scenariul 2) păstrează sfaturile
    const edited = await api().patch(`/api/v1/recipes/${recipeId}`).set(bearer(author.token)).send({ steps: ['Pasul corectat'] }).expect(200);
    expect(edited.body.recipe.usefulTips).toHaveLength(1);
  });
});

describe('Ștergerea contului (U1, GDPR)', () => {
  it('șterge și pozele cererilor de ajutor directe', async () => {
    const author = await registerUser();
    const asker = await registerUser();
    const recipeId = await createRecipe(author.token);
    const res = await askHelp(asker.token, recipeId).attach('image', TINY_PNG, png).expect(201);
    const file = path.join(UPLOADS_DIR, new URL(res.body.helpRequest.photoUrl).pathname.replace(/^\/uploads\//, ''));
    expect(existsSync(file)).toBe(true);

    await api().delete('/api/v1/users/me').set(bearer(asker.token)).send({ password: asker.input.password }).expect(204);
    expect(existsSync(file)).toBe(false);
    expect(await prisma.helpRequest.count({ where: { recipeId } })).toBe(0);
  });
});

describe('Scenariul 2, cap-coadă prin API', () => {
  it('eșec → ajutor → sfat util fixat (+15) → a doua încercare reușită (+15 pe rețetă medie, +5 autorului)', async () => {
    const ana = await registerUser();
    const mihai = await registerUser();
    const ioana = await registerUser();
    const andrei = await registerUser();
    const ciorba = await createRecipe(ana.token, { difficulty: 'MEDIUM' });

    const failed = await api()
      .post(`/api/v1/recipes/${ciorba}/cooked`)
      .set(bearer(mihai.token))
      .field('outcome', 'FAILED')
      .field('note', 'Smântâna s-a brânzit când am turnat-o în oală')
      .attach('image', TINY_PNG, png)
      .expect(201);
    const requestId = failed.body.helpRequestId;

    const tip = (await answer(ioana.token, requestId, 'Adaugă supa fierbinte în smântână treptat, nu invers.').expect(201)).body.answer.id;
    await answer(andrei.token, requestId, 'Eu nu o mai las să fiarbă după.').expect(201);

    expect((await markUseful(ana.token, tip).expect(200)).body.pointsAwarded).toBe(POINTS.usefulTip);
    const recipe = (await api().get(`/api/v1/recipes/${ciorba}`).expect(200)).body.recipe;
    expect(recipe.usefulTips[0]).toMatchObject({ id: tip, author: { id: ioana.user.id } });
    expect(recipe.helpRequestsCount).toBe(1);

    await api().patch(`/api/v1/recipes/${ciorba}`).set(bearer(ana.token)).send({ steps: ['Adaugă supa în smântână treptat'] }).expect(200);

    const ok = await api()
      .post(`/api/v1/recipes/${ciorba}/cooked`)
      .set(bearer(mihai.token))
      .field('outcome', 'SUCCESS')
      .field('note', 'Acum a ieșit!')
      .attach('image', TINY_PNG, png)
      .expect(201);
    expect(ok.body.reward.points).toBe(POINTS.cookedRecipe.MEDIUM);

    expect(await points(mihai.user.id)).toBe(POINTS.cookedRecipe.MEDIUM);
    expect(await points(ioana.user.id)).toBe(POINTS.usefulTip);
    expect(await points(ana.user.id)).toBe(POINTS.recipeCookedByOther);
  });
});
