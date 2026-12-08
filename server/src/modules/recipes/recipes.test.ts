import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';

let categoryId: number;
let ingredientIds: number[];
let techniqueId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientIds = (await api().get('/api/v1/ingredients?limit=5')).body.items.map((i: { id: number }) => i.id);
  techniqueId = (await api().get('/api/v1/techniques')).body.items[0].id;
});

const validRecipe = (overrides: Record<string, unknown> = {}) => ({
  title: 'Supă de test',
  description: 'O supă pentru teste',
  categoryId,
  servings: 4,
  prepMinutes: 30,
  difficulty: 'MEDIUM',
  techniqueIds: [techniqueId],
  ingredients: [
    { ingredientId: ingredientIds[0], quantity: 200, unit: 'G' },
    { ingredientId: ingredientIds[1], unit: 'TO_TASTE' },
  ],
  steps: ['Primul pas', 'Al doilea pas', 'Al treilea pas'],
  ...overrides,
});

describe('Rețete – publicare, editare, ștergere (U2)', () => {
  it('cere autentificare pentru publicare', async () => {
    await api().post('/api/v1/recipes').send(validRecipe()).expect(401);
  });

  it('publică o rețetă structurată, cu pașii numerotați în ordine', async () => {
    const { token, user } = await registerUser();
    const res = await api().post('/api/v1/recipes').set(bearer(token)).send(validRecipe()).expect(201);
    const r = res.body.recipe;
    expect(r).toMatchObject({ title: 'Supă de test', difficulty: 'MEDIUM', visibility: 'PUBLIC', isAuthor: true });
    expect(r.author.id).toBe(user.id);
    expect(r.steps.map((s: { position: number }) => s.position)).toEqual([1, 2, 3]);
    expect(r.ingredients).toHaveLength(2);
    expect(r.techniques[0].id).toBe(techniqueId);
  });

  it('validează datele (CG4)', async () => {
    const { token } = await registerUser();
    const res = await api()
      .post('/api/v1/recipes')
      .set(bearer(token))
      .send(validRecipe({ title: 'x', ingredients: [], steps: [] }))
      .expect(400);
    expect(Object.keys(res.body.error.details)).toEqual(expect.arrayContaining(['title', 'ingredients', 'steps']));

    await api().post('/api/v1/recipes').set(bearer(token)).send(validRecipe({ categoryId: 999999 })).expect(400);
    await api()
      .post('/api/v1/recipes')
      .set(bearer(token))
      .send(validRecipe({ ingredients: [{ ingredientId: ingredientIds[0], unit: 'G' }] }))
      .expect(400); // cantitate lipsă
    await api()
      .post('/api/v1/recipes')
      .set(bearer(token))
      .send(
        validRecipe({
          ingredients: [
            { ingredientId: ingredientIds[0], quantity: 1, unit: 'G' },
            { ingredientId: ingredientIds[0], quantity: 2, unit: 'G' },
          ],
        }),
      )
      .expect(400); // ingredient duplicat
  });

  it('doar autorul poate edita; listele trimise înlocuiesc listele vechi', async () => {
    const author = await registerUser();
    const other = await registerUser();
    const { recipe } = (await api().post('/api/v1/recipes').set(bearer(author.token)).send(validRecipe())).body;

    await api().patch(`/api/v1/recipes/${recipe.id}`).set(bearer(other.token)).send({ title: 'Furat' }).expect(403);

    const res = await api()
      .patch(`/api/v1/recipes/${recipe.id}`)
      .set(bearer(author.token))
      .send({ title: 'Supă îmbunătățită', steps: ['Pas nou unic'], categoryId })
      .expect(200);
    expect(res.body.recipe.title).toBe('Supă îmbunătățită');
    expect(res.body.recipe.steps).toEqual([{ position: 1, text: 'Pas nou unic' }]);
    expect(res.body.recipe.ingredients).toHaveLength(2); // neatinse

    // titlul nou se găsește la căutare, și fără diacritice
    const found = await api().get('/api/v1/recipes?q=supa%20imbunatatita').expect(200);
    expect(found.body.items.map((r: { id: string }) => r.id)).toContain(recipe.id);
  });

  it('doar autorul (sau adminul) poate șterge', async () => {
    const author = await registerUser();
    const other = await registerUser();
    const { recipe } = (await api().post('/api/v1/recipes').set(bearer(author.token)).send(validRecipe())).body;
    await api().delete(`/api/v1/recipes/${recipe.id}`).set(bearer(other.token)).expect(403);
    await api().delete(`/api/v1/recipes/${recipe.id}`).set(bearer(author.token)).expect(204);
    await api().get(`/api/v1/recipes/${recipe.id}`).expect(404);
  });

  it('utilizatorii suspendați nu pot publica (M4)', async () => {
    const { token, user } = await registerUser();
    await prisma.user.update({ where: { id: user.id }, data: { suspendedUntil: new Date(Date.now() + 86_400_000) } });
    await api().post('/api/v1/recipes').set(bearer(token)).send(validRecipe()).expect(403);
    await api().get('/api/v1/recipes').set(bearer(token)).expect(200); // poate citi în continuare
  });
});

describe('Rețete – vizibilitate (U18) și listare', () => {
  it('rețetele private și nelistate nu apar în listă; nelistatele se deschid cu linkul', async () => {
    const author = await registerUser();
    const other = await registerUser();
    const priv = (await api().post('/api/v1/recipes').set(bearer(author.token)).send(validRecipe({ title: 'Rețeta bunicii', visibility: 'PRIVATE' }))).body.recipe;
    const unl = (await api().post('/api/v1/recipes').set(bearer(author.token)).send(validRecipe({ title: 'Pentru familie', visibility: 'UNLISTED' }))).body.recipe;
    expect(unl.shareToken).toBeTypeOf('string');

    await api().get(`/api/v1/recipes/${priv.id}`).set(bearer(other.token)).expect(404);
    await api().get(`/api/v1/recipes/${priv.id}`).set(bearer(author.token)).expect(200);
    await api().get(`/api/v1/recipes/${unl.id}`).expect(404);
    const shared = await api().get(`/api/v1/recipes/${unl.id}?share=${unl.shareToken}`).expect(200);
    expect(shared.body.recipe.shareToken).toBeUndefined(); // doar autorul vede tokenul

    const pub = await api().get(`/api/v1/recipes?author=${author.user.username}`).expect(200);
    expect(pub.body.total).toBe(0);
    const mine = await api().get('/api/v1/recipes?mine=true').set(bearer(author.token)).expect(200);
    expect(mine.body.total).toBe(2);
    await api().get('/api/v1/recipes?mine=true').expect(403);
  });

  it('filtrează după titlu, dificultate și timp, și paginează', async () => {
    const { token } = await registerUser();
    await api().post('/api/v1/recipes').set(bearer(token)).send(validRecipe({ title: 'Zacuscă rapidă xyz', difficulty: 'EASY', prepMinutes: 15 })).expect(201);
    await api().post('/api/v1/recipes').set(bearer(token)).send(validRecipe({ title: 'Zacuscă lentă xyz', difficulty: 'HARD', prepMinutes: 240 })).expect(201);

    const byTitle = await api().get('/api/v1/recipes?q=zacuscă').expect(200);
    expect(byTitle.body.total).toBe(2);

    // fără diacritice, cu majuscule și cu mai multe cuvinte (U3)
    for (const q of ['zacusca', 'ZACUSCA RAPIDA', 'zacusca  rapida xyz']) {
      const res = await api().get(`/api/v1/recipes?q=${encodeURIComponent(q)}`).expect(200);
      expect(res.body.items.map((r: { title: string }) => r.title), q).toContain('Zacuscă rapidă xyz');
    }

    const easyQuick = await api().get('/api/v1/recipes?q=Zacuscă&difficulty=EASY&maxMinutes=30').expect(200);
    expect(easyQuick.body.items.map((r: { title: string }) => r.title)).toEqual(['Zacuscă rapidă xyz']);

    const page = await api().get('/api/v1/recipes?pageSize=1&page=2').expect(200);
    expect(page.body).toMatchObject({ page: 2, pageSize: 1 });
    expect(page.body.items).toHaveLength(1);
  });
});

describe('Rețete – fotografii', () => {
  it('încarcă o imagine validă și respinge fișierele care nu sunt imagini', async () => {
    const author = await registerUser();
    const other = await registerUser();
    const { recipe } = (await api().post('/api/v1/recipes').set(bearer(author.token)).send(validRecipe())).body;

    await api()
      .post(`/api/v1/recipes/${recipe.id}/images`)
      .set(bearer(other.token))
      .attach('image', TINY_PNG, { filename: 'a.png', contentType: 'image/png' })
      .expect(403);

    const up = await api()
      .post(`/api/v1/recipes/${recipe.id}/images`)
      .set(bearer(author.token))
      .attach('image', TINY_PNG, { filename: 'a.png', contentType: 'image/png' })
      .expect(201);
    expect(up.body.image.url).toMatch(/\/uploads\/recipes\/.+\.png$/);

    await api()
      .post(`/api/v1/recipes/${recipe.id}/images`)
      .set(bearer(author.token))
      .attach('image', Buffer.from('nu sunt o imagine'), { filename: 'b.png', contentType: 'image/png' })
      .expect(400);

    const list = await api().get(`/api/v1/recipes?author=${author.user.username}`).expect(200);
    expect(list.body.items[0].coverUrl).toBe(up.body.image.url);

    await api().delete(`/api/v1/recipes/${recipe.id}/images/${up.body.image.id}`).set(bearer(author.token)).expect(204);
  });
});
