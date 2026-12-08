import { describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser } from '../../test/helpers.js';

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

  it('șterge contul, datele personale și rețetele, cerând parola', async () => {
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
    expect(await prisma.recipe.count({ where: { authorId: user.id } })).toBe(0);

    await api().post('/api/v1/auth/login').send({ identifier: input.email, password: input.password }).expect(401);
    await api().get('/api/v1/auth/me').set(bearer(token)).expect(401);
    await api().get(`/api/v1/users/${input.username}`).expect(404);
  });
});
