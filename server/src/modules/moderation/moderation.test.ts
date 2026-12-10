import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { POINTS } from '../gamification/rules.js';

let categoryId: number;
let ingredientId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
});

async function createRecipe(token: string) {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title: 'Rețetă moderată', categoryId, servings: 2, prepMinutes: 20, difficulty: 'EASY', techniqueIds: [], visibility: 'PUBLIC',
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

async function moderator(role: 'INFLUENCER' | 'ADMIN' = 'INFLUENCER') {
  const u = await registerUser();
  await prisma.user.update({ where: { id: u.user.id }, data: { role } });
  return u;
}

const report = (token: string, targetType: string, targetId: string, reason = 'SPAM') =>
  api().post('/api/v1/reports').set(bearer(token)).send({ targetType, targetId, reason }).expect(201).then((r) => r.body.report.id as string);
const decide = (token: string, reportId: string, body: Record<string, unknown>) =>
  api().post(`/api/v1/moderation/reports/${reportId}/decision`).set(bearer(token)).send(body);
const queue = async (token: string) => (await api().get('/api/v1/moderation/reports?pageSize=50').set(bearer(token)).expect(200)).body;
const points = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).points;
const JUSTIFICATION = 'Poza nu arată rețeta, e o reclamă.';

/** Rețeta lui `author`, cu un „Am gătit-o” reușit al lui `cook` (cook +10, author +5). */
async function cookedRecipe() {
  const author = await registerUser();
  const cook = await registerUser();
  const recipeId = await createRecipe(author.token);
  const cookLog = (
    await api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(cook.token)).field('outcome', 'SUCCESS')
      .attach('image', TINY_PNG, { filename: 'p.png', contentType: 'image/png' }).expect(201)
  ).body.cookLog;
  return { author, cook, recipeId, cookLogId: cookLog.id as string };
}

describe('Coada de moderare (M1, M2)', () => {
  beforeEach(async () => {
    // coada e globală: închidem raportările rămase de la alte teste, ca ordinea să fie verificabilă
    await prisma.report.updateMany({ where: { status: 'OPEN' }, data: { status: 'DISMISSED', resolvedAt: new Date() } });
  });

  it('doar Influencerii și administratorii au acces (USER → 403, fără cont → 401)', async () => {
    const user = await registerUser();
    await api().get('/api/v1/moderation/reports').set(bearer(user.token)).expect(403);
    await decide(user.token, '00000000-0000-0000-0000-000000000000', { action: 'KEEP', justification: JUSTIFICATION }).expect(403);
    await api().get('/api/v1/moderation/reports').expect(401);
    await api().get('/api/v1/moderation/reports').set(bearer((await moderator('ADMIN')).token)).expect(200);
  });

  it('grupează pe țintă și ordonează după prioritate, apoi după vechime', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const [r1, r2, r3] = [await createRecipe(author.token), await createRecipe(author.token), await createRecipe(author.token)];
    const [a, b, c] = [await registerUser(), await registerUser(), await registerUser()];

    await report(a.token, 'RECIPE', r3, 'ABUSE'); // 50, cea mai veche
    await report(a.token, 'RECIPE', r1, 'SPAM'); // 20
    const r1Abuse = await report(b.token, 'RECIPE', r1, 'ABUSE'); // 50, mai nouă decât cea de pe r3
    await report(c.token, 'RECIPE', r2, 'FOOD_SAFETY'); // 100

    const { items, total } = await queue(mod.token);
    expect(total).toBe(3);
    expect(items.map((g: { targetId: string }) => g.targetId)).toEqual([r2, r3, r1]);
    expect(items[2]).toMatchObject({
      targetType: 'RECIPE', priority: 50, reportsCount: 2, reasons: ['ABUSE', 'SPAM'], reportId: r1Abuse,
      target: { status: 'VISIBLE', preview: { title: 'Rețetă moderată', link: `/recipes/${r1}`, author: { id: author.user.id } } },
    });
    expect(items[2].reports).toHaveLength(2);
    expect(items[2].reports[0]).not.toHaveProperty('reporterId'); // moderatorii nu văd cine a raportat
  });

  it('HIDE pe un „Am gătit-o”: retrage punctele (și +5 ale autorului), scade cookedCount, închide toate raportările, notifică și auditează', async () => {
    const mod = await moderator();
    const { author, cook, recipeId, cookLogId } = await cookedRecipe();
    expect(await points(cook.user.id)).toBe(POINTS.cookedRecipe.EASY);
    expect(await points(author.user.id)).toBe(POINTS.recipeCookedByOther);
    const [x, y] = [await registerUser(), await registerUser()];
    const first = await report(x.token, 'COOK_LOG', cookLogId, 'SPAM');
    const second = await report(y.token, 'COOK_LOG', cookLogId, 'COPYRIGHT');

    const res = await decide(mod.token, first, { action: 'HIDE', justification: JUSTIFICATION }).expect(200);
    expect(res.body).toMatchObject({ decision: { reportId: first, action: 'HIDE', justification: JUSTIFICATION, suspendDays: null }, closedReports: 2 });

    expect(await points(cook.user.id)).toBe(0);
    expect(await points(author.user.id)).toBe(0);
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId } })).cookedCount).toBe(0);
    expect((await prisma.cookLog.findUniqueOrThrow({ where: { id: cookLogId } })).status).toBe('HIDDEN');
    expect((await api().get(`/api/v1/recipes/${recipeId}/cooked`).expect(200)).body.total).toBe(0);

    for (const id of [first, second]) {
      const r = await prisma.report.findUniqueOrThrow({ where: { id } });
      expect(r.status).toBe('RESOLVED');
      expect(r.resolvedAt).not.toBeNull();
    }
    expect(await prisma.moderationDecision.findUniqueOrThrow({ where: { reportId: first } })).toMatchObject({ moderatorId: mod.user.id, action: 'HIDE' });

    const log = await prisma.auditLog.findFirstOrThrow({ where: { actorId: mod.user.id, action: 'MODERATION_DECISION' } });
    expect(log).toMatchObject({ targetType: 'COOK_LOG', targetId: cookLogId });
    expect(log.metadata).toMatchObject({ decision: 'HIDE', justification: JUSTIFICATION, pointsRevoked: true });

    const notes = await prisma.notification.findMany({ where: { type: 'REPORT_DECISION', userId: { in: [x.user.id, y.user.id, cook.user.id] } } });
    expect(notes).toHaveLength(3);
    const toCook = notes.find((n) => n.userId === cook.user.id)!;
    expect(toCook.message).toContain('conținutul a fost ascuns, iar punctele primite pentru el au fost retrase');
    expect(toCook.message).toContain(JUSTIFICATION);
    expect(notes.find((n) => n.userId === x.user.id)!.message).toMatch(/^Am analizat raportarea ta despre „Am gătit-o”-ul de pe rețeta „Rețetă moderată”/);

    // a doua decizie pe aceeași raportare sau pe alta de pe aceeași țintă: deja închise
    await decide(mod.token, first, { action: 'KEEP', justification: JUSTIFICATION }).expect(409);
    await decide(mod.token, second, { action: 'KEEP', justification: JUSTIFICATION }).expect(409);
  });

  it('HIDE pe un răspuns marcat sfat util retrage punctele lui', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const helper = await registerUser();
    const recipeId = await createRecipe(author.token);
    const help = (await api().post(`/api/v1/recipes/${recipeId}/help`).set(bearer(helper.token)).field('description', 'Cum fac sosul mai gros?').expect(201)).body.helpRequest;
    const answer = (await api().post(`/api/v1/help/${help.id}/answers`).set(bearer(helper.token)).send({ text: 'Lasă-l să scadă.' }).expect(201)).body.answer;
    await api().post(`/api/v1/answers/${answer.id}/useful`).set(bearer(author.token)).expect(200);
    expect(await points(helper.user.id)).toBe(POINTS.usefulTip);

    const reportId = await report(author.token, 'HELP_ANSWER', answer.id, 'ABUSE');
    await decide(mod.token, reportId, { action: 'DELETE', justification: JUSTIFICATION }).expect(200);
    expect(await points(helper.user.id)).toBe(0);
    expect((await api().get(`/api/v1/recipes/${recipeId}`).expect(200)).body.recipe.usefulTips).toEqual([]);
  });

  it('conținutul ascuns dispare din listele publice: comentariu, rețetă', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const reader = await registerUser();
    const recipeId = await createRecipe(author.token);
    const comment = (await api().post(`/api/v1/recipes/${recipeId}/comments`).set(bearer(reader.token)).send({ text: 'Spam spam' }).expect(201)).body.comment;

    await decide(mod.token, await report(author.token, 'COMMENT', comment.id), { action: 'HIDE', justification: JUSTIFICATION }).expect(200);
    expect((await api().get(`/api/v1/recipes/${recipeId}/comments`)).body.total).toBe(0);
    expect((await api().get(`/api/v1/recipes/${recipeId}`)).body.recipe.commentsCount).toBe(0);

    await decide(mod.token, await report(reader.token, 'RECIPE', recipeId), { action: 'HIDE', justification: JUSTIFICATION }).expect(200);
    await api().get(`/api/v1/recipes/${recipeId}`).set(bearer(reader.token)).expect(404);
    const list = (await api().get('/api/v1/recipes?q=reteta%20moderata&pageSize=50')).body.items;
    expect(list.some((r: { id: string }) => r.id === recipeId)).toBe(false);
    await api().get(`/api/v1/recipes/${recipeId}`).set(bearer(mod.token)).expect(200); // moderatorii o văd în continuare
  });

  it('KEEP: raportările devin DISMISSED, conținutul rămâne, ambele părți sunt notificate', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const reporter = await registerUser();
    const recipeId = await createRecipe(author.token);
    const reportId = await report(reporter.token, 'RECIPE', recipeId, 'COPYRIGHT');

    await decide(mod.token, reportId, { action: 'KEEP', justification: 'Pozele sunt ale autorului.' }).expect(200);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: reportId } })).status).toBe('DISMISSED');
    await api().get(`/api/v1/recipes/${recipeId}`).expect(200);
    const toAuthor = await prisma.notification.findFirstOrThrow({ where: { userId: author.user.id, type: 'REPORT_DECISION' } });
    expect(toAuthor.message).toContain('nu am găsit o încălcare a regulilor');
    expect(toAuthor.message).not.toContain(reporter.user.username);
    expect(await prisma.notification.count({ where: { userId: reporter.user.id, type: 'REPORT_DECISION' } })).toBe(1);
  });

  it('SUSPEND_USER (M4): contul suspendat poate citi, dar primește 403 la scriere, cu data în mesaj', async () => {
    const mod = await moderator();
    const troll = await registerUser();
    const reporter = await registerUser();
    const reportId = await report(reporter.token, 'USER', troll.user.id, 'ABUSE');

    const before = Date.now();
    await decide(mod.token, reportId, { action: 'SUSPEND_USER', justification: 'Insultă alți utilizatori.', suspendDays: 3 }).expect(200);
    const { suspendedUntil } = await prisma.user.findUniqueOrThrow({ where: { id: troll.user.id } });
    expect(suspendedUntil!.getTime()).toBeGreaterThanOrEqual(before + 3 * 86_400_000 - 1000);
    expect(suspendedUntil!.getTime()).toBeLessThanOrEqual(Date.now() + 3 * 86_400_000);

    const recipeId = await createRecipe(reporter.token);
    const res = await api().post(`/api/v1/recipes/${recipeId}/comments`).set(bearer(troll.token)).send({ text: 'Încă scriu' }).expect(403);
    expect(res.body.error).toMatchObject({ code: 'SUSPENDED' });
    expect(res.body.error.message).toMatch(/^Contul tău este suspendat până la \d{1,2} \w+ \d{4}/);
    await api().get(`/api/v1/recipes/${recipeId}`).set(bearer(troll.token)).expect(200);
    expect((await prisma.notification.findFirstOrThrow({ where: { userId: troll.user.id } })).message).toContain('contul tău este suspendat până la');
  });

  it('validează decizia: justificare scurtă, zile lipsă sau în afara intervalului, acțiune nepermisă pe un profil', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const reporter = await registerUser();
    const reportId = await report(reporter.token, 'RECIPE', await createRecipe(author.token));
    const userReport = await report(reporter.token, 'USER', author.user.id, 'ABUSE');

    await decide(mod.token, reportId, { action: 'HIDE', justification: '  scurt    ' }).expect(400); // sub 10 caractere după trim
    await decide(mod.token, reportId, { action: 'SUSPEND_USER', justification: JUSTIFICATION }).expect(400);
    await decide(mod.token, reportId, { action: 'SUSPEND_USER', justification: JUSTIFICATION, suspendDays: 31 }).expect(400);
    await decide(mod.token, reportId, { action: 'SUSPEND_USER', justification: JUSTIFICATION, suspendDays: 0 }).expect(400);
    await decide(mod.token, reportId, { action: 'BAN', justification: JUSTIFICATION }).expect(400);
    await decide(mod.token, userReport, { action: 'HIDE', justification: JUSTIFICATION }).expect(400);
    await decide(mod.token, '00000000-0000-0000-0000-000000000000', { action: 'KEEP', justification: JUSTIFICATION }).expect(404);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: reportId } })).status).toBe('OPEN'); // nicio decizie invalidă nu a închis-o
  });

  it('moderatorul nu decide asupra propriului conținut sau a propriului cont (403); un administrator nu poate fi suspendat', async () => {
    const mod = await moderator();
    const other = await registerUser();
    const recipeId = await createRecipe(mod.token);
    await decide(mod.token, await report(other.token, 'RECIPE', recipeId), { action: 'KEEP', justification: JUSTIFICATION }).expect(403);
    await decide(mod.token, await report(other.token, 'USER', mod.user.id, 'ABUSE'), { action: 'KEEP', justification: JUSTIFICATION }).expect(403);

    const admin = await moderator('ADMIN');
    const adminReport = await report(other.token, 'USER', admin.user.id, 'ABUSE');
    await decide(mod.token, adminReport, { action: 'SUSPEND_USER', justification: JUSTIFICATION, suspendDays: 2 }).expect(403);
    await decide(mod.token, adminReport, { action: 'WARN_AUTHOR', justification: JUSTIFICATION }).expect(200);
  });

  it('ținta dispărută: se poate doar închide raportarea (KEEP), fără notificare pentru autor', async () => {
    const mod = await moderator();
    const author = await registerUser();
    const reader = await registerUser();
    const recipeId = await createRecipe(author.token);
    const comment = (await api().post(`/api/v1/recipes/${recipeId}/comments`).set(bearer(reader.token)).send({ text: 'Dispare' }).expect(201)).body.comment;
    const reportId = await report(author.token, 'COMMENT', comment.id);
    await prisma.comment.delete({ where: { id: comment.id } });

    expect((await queue(mod.token)).items.find((g: { targetId: string }) => g.targetId === comment.id).target).toBeNull();
    await decide(mod.token, reportId, { action: 'HIDE', justification: JUSTIFICATION }).expect(400);
    await decide(mod.token, reportId, { action: 'KEEP', justification: JUSTIFICATION }).expect(200);
    expect(await prisma.notification.count({ where: { userId: reader.user.id } })).toBe(0);
    // autorul rețetei a primit și notificarea comentariului (U15); de la decizie, una singură
    expect(await prisma.notification.count({ where: { userId: author.user.id, type: 'REPORT_DECISION' } })).toBe(1);
  });

  it('două decizii simultane pe aceeași țintă: doar una trece, punctele se retrag o singură dată', async () => {
    const mod = await moderator();
    const mod2 = await moderator();
    const { cook, recipeId, cookLogId } = await cookedRecipe();
    const r1 = await report((await registerUser()).token, 'COOK_LOG', cookLogId);
    const r2 = await report((await registerUser()).token, 'COOK_LOG', cookLogId);

    const results = await Promise.all([
      decide(mod.token, r1, { action: 'HIDE', justification: JUSTIFICATION }),
      decide(mod2.token, r2, { action: 'DELETE', justification: JUSTIFICATION }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await points(cook.user.id)).toBe(0);
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId } })).cookedCount).toBe(0);
    expect(await prisma.moderationDecision.count({ where: { reportId: { in: [r1, r2] } } })).toBe(1);
  });
});
