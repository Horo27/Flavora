import { describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';
import { POINTS } from '../gamification/rules.js';

async function firstIds() {
  const [cat] = (await api().get('/api/v1/categories')).body.items;
  const [ing] = (await api().get('/api/v1/ingredients?q=ou')).body.items;
  return { categoryId: cat.id as number, ingredientId: ing.id as number };
}

describe('Profil și ștergerea contului (U1, GDPR)', () => {
  it('actualizează profilul și afișează profilul public', async () => {
    const { token, user } = await registerUser();
    const res = await api().patch('/api/v1/users/me').set(bearer(token)).send({ bio: 'Gătesc seara' }).expect(200);
    expect(res.body.user.bio).toBe('Gătesc seara');
    const pub = await api().get(`/api/v1/users/${user.username}`).expect(200);
    expect(pub.body.user).toMatchObject({ username: user.username, bio: 'Gătesc seara', recipesCount: 0 });
    expect(pub.body.user.email).toBeUndefined();
  });

  it('schimbă parola doar cu parola curentă corectă', async () => {
    const { token, input } = await registerUser();
    await api().post('/api/v1/users/me/password').set(bearer(token)).send({ currentPassword: 'Gresit123', newPassword: 'Noua12345' }).expect(401);
    await api().post('/api/v1/users/me/password').set(bearer(token)).send({ currentPassword: input.password, newPassword: 'Noua12345' }).expect(204);
    await api().post('/api/v1/auth/login').send({ identifier: input.username, password: 'Noua12345' }).expect(200);
  });

  it('șterge contul și datele personale, cerând parola', async () => {
    const { token, input, user } = await registerUser();
    const { categoryId, ingredientId } = await firstIds();
    await api()
      .post('/api/v1/recipes')
      .set(bearer(token))
      .send({
        title: 'Rețetă de șters', categoryId, servings: 2, prepMinutes: 10, difficulty: 'EASY',
        ingredients: [{ ingredientId, quantity: 2, unit: 'PIECE' }], steps: ['Un pas simplu'],
      })
      .expect(201);

    await api().delete('/api/v1/users/me').set(bearer(token)).send({ password: 'Gresit123' }).expect(401);
    await api().delete('/api/v1/users/me').set(bearer(token)).send({ password: input.password }).expect(204);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.email).not.toBe(input.email);
    expect(row.displayName).toBe('Cont șters');
    expect(row.username).toMatch(/^cont_sters_/);
    expect(row.bio).toBeNull();
    expect(await prisma.refreshToken.count({ where: { userId: user.id } })).toBe(0);

    await api().post('/api/v1/auth/login').send({ identifier: input.email, password: input.password }).expect(401);
    await api().get('/api/v1/auth/me').set(bearer(token)).expect(401);
    await api().get(`/api/v1/users/${input.username}`).expect(404);
  });

  it('un cont suspendat nu poate modifica nimic, dar își poate șterge contul (GDPR)', async () => {
    const { token, input, user } = await registerUser();
    await prisma.user.update({ where: { id: user.id }, data: { suspendedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000) } });

    const blocked = await api().patch('/api/v1/users/me').set(bearer(token)).send({ bio: 'Încerc' }).expect(403);
    expect(blocked.body.error.code).toBe('SUSPENDED');

    await api().delete('/api/v1/users/me').set(bearer(token)).send({ password: 'Gresit123' }).expect(401);
    await api().delete('/api/v1/users/me').set(bearer(token)).send({ password: input.password }).expect(204);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.deletedAt).not.toBeNull();
    expect(row.displayName).toBe('Cont șters');
    await api().post('/api/v1/auth/login').send({ identifier: input.email, password: input.password }).expect(401);
  });

  it('Varianta B: rețetele publice rămân cu „Cont șters”, iar „Am gătit-o”-urile și punctele altora rămân', async () => {
    const author = await registerUser();
    const ioana = await registerUser({ displayName: 'Ioana Test' });
    const fan = await registerUser();
    const { categoryId, ingredientId } = await firstIds();
    const create = async (title: string, visibility: string) =>
      (
        await api()
          .post('/api/v1/recipes')
          .set(bearer(author.token))
          .send({
            title, categoryId, servings: 2, prepMinutes: 10, difficulty: 'EASY', visibility,
            ingredients: [{ ingredientId, quantity: 2, unit: 'PIECE' }], steps: ['Un pas simplu'],
          })
          .expect(201)
      ).body.recipe.id as string;
    const cook = (token: string, recipeId: string) =>
      api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(token)).field('outcome', 'SUCCESS')
        .attach('image', TINY_PNG, { filename: 'p.png', contentType: 'image/png' }).expect(201);

    const kept = await create('Rețetă publică păstrată', 'PUBLIC');
    const unused = await create('Rețetă privată nefolosită', 'PRIVATE');
    const usedPrivate = await create('Rețetă făcută privată', 'PUBLIC');
    await cook(ioana.token, kept);
    await cook(ioana.token, usedPrivate);
    await api().patch(`/api/v1/recipes/${usedPrivate}`).set(bearer(author.token)).send({ visibility: 'PRIVATE' }).expect(200);
    await api().put(`/api/v1/recipes/${kept}/like`).set(bearer(author.token)).expect(200);
    const ioanaPoints = (await prisma.user.findUniqueOrThrow({ where: { id: ioana.user.id } })).points;
    expect(ioanaPoints).toBe(2 * POINTS.cookedRecipe.EASY);

    await api().delete('/api/v1/users/me').set(bearer(author.token)).send({ password: author.input.password }).expect(204);

    // rețeta publică rămâne, cu autorul anonimizat; „Am gătit-o”-ul și punctele Ioanei rămân
    const recipe = (await api().get(`/api/v1/recipes/${kept}`).expect(200)).body.recipe;
    expect(recipe.author.displayName).toBe('Cont șters');
    expect(recipe).toMatchObject({ cookedCount: 1, likesCount: 0 });
    const logs = (await api().get(`/api/v1/recipes/${kept}/cooked`).expect(200)).body.items;
    expect(logs.map((l: { author: { id: string } }) => l.author.id)).toEqual([ioana.user.id]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ioana.user.id } })).points).toBe(ioanaPoints);
    expect(await prisma.pointTransaction.count({ where: { userId: ioana.user.id, revokedAt: null } })).toBe(2);

    // rețetele private: cea nefolosită se șterge fizic, cea cu conținutul altora logic, fără să-l atingă
    expect(await prisma.recipe.findUnique({ where: { id: unused } })).toBeNull();
    expect((await prisma.recipe.findUniqueOrThrow({ where: { id: usedPrivate } })).status).toBe('DELETED');
    await api().get(`/api/v1/recipes/${usedPrivate}`).expect(404);
    expect(await prisma.cookLog.count({ where: { recipeId: usedPrivate, userId: ioana.user.id } })).toBe(1);

    // contul șters nu mai primește puncte pentru rețeta păstrată
    await api().put(`/api/v1/recipes/${kept}/like`).set(bearer(fan.token)).expect(200);
    await cook(fan.token, kept);
    expect(await prisma.pointTransaction.count({ where: { userId: author.user.id } })).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: fan.user.id } })).points).toBe(POINTS.cookedRecipe.EASY);

    const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'ACCOUNT_DELETED', targetId: author.user.id } });
    expect(entry).toMatchObject({ actorId: author.user.id, metadata: { recipesKept: 1, privateRecipesDeleted: 2 } });
  });
});
