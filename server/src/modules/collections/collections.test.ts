import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser } from '../../test/helpers.js';

let categoryId: number;
let ingredientId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
});

async function createRecipe(token: string, title = 'Rețetă de salvat', visibility = 'PUBLIC') {
  const res = await api()
    .post('/api/v1/recipes')
    .set(bearer(token))
    .send({
      title, categoryId, servings: 2, prepMinutes: 20, difficulty: 'EASY', techniqueIds: [], visibility,
      ingredients: [{ ingredientId, quantity: 100, unit: 'G' }], steps: ['Un pas simplu'],
    })
    .expect(201);
  return res.body.recipe.id as string;
}

const create = (token: string, name: string) => api().post('/api/v1/collections').set(bearer(token)).send({ name });
const save = (token: string, collectionId: string, recipeId: string) =>
  api().put(`/api/v1/collections/${collectionId}/items/${recipeId}`).set(bearer(token));
const detail = (token: string, collectionId: string) => api().get(`/api/v1/collections/${collectionId}`).set(bearer(token));
const titles = (body: { recipes: { items: { title: string }[] } }) => body.recipes.items.map((r) => r.title);

describe('Colecții (U7)', () => {
  it('creează, salvează rețete, redenumește, scoate o rețetă și șterge colecția', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const r1 = await createRecipe(author.token, 'Ciorbă');
    const r2 = await createRecipe(author.token, 'Plăcintă');

    const created = await create(me.token, '  Deserturi  ').expect(201);
    expect(created.body.collection).toMatchObject({ name: 'Deserturi', recipesCount: 0, coverUrl: null });
    expect(created.body.collection.containsRecipe).toBeUndefined();
    const id = created.body.collection.id as string;

    await save(me.token, id, r1).expect(204);
    await save(me.token, id, r2).expect(204);
    await save(me.token, id, r2).expect(204); // idempotent

    const list = (await api().get(`/api/v1/collections?recipeId=${r1}`).set(bearer(me.token)).expect(200)).body;
    expect(list.items).toEqual([expect.objectContaining({ id, name: 'Deserturi', recipesCount: 2, containsRecipe: true })]);
    const other = await createRecipe(author.token, 'Alta');
    expect((await api().get(`/api/v1/collections?recipeId=${other}`).set(bearer(me.token))).body.items[0].containsRecipe).toBe(false);

    const body = (await detail(me.token, id).expect(200)).body;
    expect(body.collection).toMatchObject({ id, recipesCount: 2 });
    expect(titles(body)).toEqual(['Plăcintă', 'Ciorbă']); // cele salvate cel mai recent primele
    expect(body.recipes).toMatchObject({ page: 1, total: 2 });

    const renamed = await api().patch(`/api/v1/collections/${id}`).set(bearer(me.token)).send({ name: 'Mâncăruri' }).expect(200);
    expect(renamed.body.collection).toMatchObject({ id, name: 'Mâncăruri', recipesCount: 2 });

    await api().delete(`/api/v1/collections/${id}/items/${r1}`).set(bearer(me.token)).expect(204);
    await api().delete(`/api/v1/collections/${id}/items/${r1}`).set(bearer(me.token)).expect(204); // idempotent
    expect(titles((await detail(me.token, id)).body)).toEqual(['Plăcintă']);

    await api().delete(`/api/v1/collections/${id}`).set(bearer(me.token)).expect(204);
    await detail(me.token, id).expect(404);
    expect(await prisma.collectionItem.count({ where: { collectionId: id } })).toBe(0);
  });

  it('nume duplicat la același utilizator → 409, fără să conteze majusculele; alt utilizator îl poate folosi', async () => {
    const me = await registerUser();
    const other = await registerUser();
    await create(me.token, 'Favorite').expect(201);

    const dup = await create(me.token, 'favorite').expect(409);
    expect(dup.body.error.message).toBe('Ai deja o colecție cu acest nume');
    await create(other.token, 'Favorite').expect(201);

    const second = (await create(me.token, 'Pentru weekend').expect(201)).body.collection.id;
    await api().patch(`/api/v1/collections/${second}`).set(bearer(me.token)).send({ name: 'FAVORITE' }).expect(409);
    // redenumirea în același nume, cu alte majuscule, e permisă
    await api().patch(`/api/v1/collections/${second}`).set(bearer(me.token)).send({ name: 'Pentru Weekend' }).expect(200);
  });

  it('numele e obligatoriu și are cel mult 60 de caractere', async () => {
    const me = await registerUser();
    await create(me.token, '   ').expect(400);
    await create(me.token, 'a'.repeat(61)).expect(400);
    await api().post('/api/v1/collections').set(bearer(me.token)).send({}).expect(400);
  });

  it('colecția altcuiva → 404 la citire, modificare, ștergere și salvare; fără cont → 401', async () => {
    const owner = await registerUser();
    const intruder = await registerUser();
    const recipeId = await createRecipe(owner.token);
    const id = (await create(owner.token, 'A mea')).body.collection.id;

    await detail(intruder.token, id).expect(404);
    await api().patch(`/api/v1/collections/${id}`).set(bearer(intruder.token)).send({ name: 'Furată' }).expect(404);
    await api().delete(`/api/v1/collections/${id}`).set(bearer(intruder.token)).expect(404);
    await save(intruder.token, id, recipeId).expect(404);
    await api().delete(`/api/v1/collections/${id}/items/${recipeId}`).set(bearer(intruder.token)).expect(404);
    expect((await api().get('/api/v1/collections').set(bearer(intruder.token))).body.items).toEqual([]);

    await api().get('/api/v1/collections').expect(401);
    await api().get(`/api/v1/collections/${id}`).expect(401);
  });

  it('nu se pot salva rețetele private sau „doar cu link” ale altora, nici cele inexistente', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const id = (await create(me.token, 'Test')).body.collection.id;

    await save(me.token, id, await createRecipe(author.token, 'Privată', 'PRIVATE')).expect(404);
    await save(me.token, id, await createRecipe(author.token, 'Nelistată', 'UNLISTED')).expect(404);
    await save(me.token, id, '00000000-0000-0000-0000-000000000000').expect(404);
    await save(me.token, id, await createRecipe(me.token, 'Privata mea', 'PRIVATE')).expect(204);
  });

  it('rețetele devenite private, șterse sau ascunse nu mai apar și nu se numără; ale mele private rămân', async () => {
    const author = await registerUser();
    const me = await registerUser();
    const id = (await create(me.token, 'Amestec')).body.collection.id;
    const willBePrivate = await createRecipe(author.token, 'Devine privată');
    const willBeDeleted = await createRecipe(author.token, 'Va fi ștearsă');
    const willBeHidden = await createRecipe(author.token, 'Va fi ascunsă');
    const stays = await createRecipe(author.token, 'Rămâne');
    const minePrivate = await createRecipe(me.token, 'Privata mea', 'PRIVATE');
    for (const r of [willBePrivate, willBeDeleted, willBeHidden, stays, minePrivate]) await save(me.token, id, r).expect(204);

    await api().patch(`/api/v1/recipes/${willBePrivate}`).set(bearer(author.token)).send({ visibility: 'PRIVATE' }).expect(200);
    await api().delete(`/api/v1/recipes/${willBeDeleted}`).set(bearer(author.token)).expect(204);
    await prisma.recipe.update({ where: { id: willBeHidden }, data: { status: 'HIDDEN' } });

    const body = (await detail(me.token, id).expect(200)).body;
    expect(titles(body).sort()).toEqual(['Privata mea', 'Rămâne']);
    expect(body.collection.recipesCount).toBe(2);
    expect(body.recipes.total).toBe(2);
    expect((await api().get('/api/v1/collections').set(bearer(me.token))).body.items[0].recipesCount).toBe(2);
  });
});
