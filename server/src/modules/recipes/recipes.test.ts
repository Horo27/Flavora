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

describe('Rețete – „Ce am în frigider” (U3)', () => {
  type FridgeItem = { id: string; title: string; missingCount: number; missing: { id: number; name: string }[] };

  // Ingrediente pe care nu le folosesc nici rețetele din seed, nici validRecipe(); „sare” este ingredient de bază
  const NAMES = ['tofu', 'creveți', 'somon', 'linte', 'năut', 'migdale', 'stafide', 'sare'] as const;
  const ing = {} as Record<(typeof NAMES)[number], number>;
  let author: Awaited<ReturnType<typeof registerUser>>;
  let otherCategoryId: number;

  beforeAll(async () => {
    author = await registerUser();
    otherCategoryId = (await api().get('/api/v1/categories')).body.items[1].id;
    for (const name of NAMES) {
      const res = await api().get(`/api/v1/ingredients?q=${encodeURIComponent(name)}`).expect(200);
      const found = res.body.items.find((i: { name: string }) => i.name === name);
      expect(found, name).toBeDefined();
      ing[name] = found.id;
    }
  });

  const publish = async (title: string, names: (typeof NAMES)[number][], overrides: Record<string, unknown> = {}) => {
    const ingredients = names.map((n) => ({ ingredientId: ing[n], quantity: 100, unit: 'G' }));
    const res = await api()
      .post('/api/v1/recipes')
      .set(bearer(author.token))
      .send(validRecipe({ title, ingredients, ...overrides }))
      .expect(201);
    return res.body.recipe.id as string;
  };
  const search = (query: string) => api().get(`/api/v1/recipes/by-ingredients?${query}`);
  const idsOf = (...names: (typeof NAMES)[number][]) => names.map((n) => ing[n]).join(',');

  it('ordonează după ingredientele lipsă, apoi după cât de des a fost gătită; ingredientele de bază nu lipsesc', async () => {
    const complete = await publish('Frigider: complet', ['tofu', 'creveți', 'sare']);
    const noSalmon = await publish('Frigider: fără somon', ['tofu', 'somon', 'sare']);
    const noLentils = await publish('Frigider: fără linte', ['creveți', 'linte']);
    const missingTwo = await publish('Frigider: lipsesc două', ['tofu', 'somon', 'linte']);
    const unrelated = await publish('Frigider: nimic din ce am', ['somon', 'linte', 'sare']);
    // la egalitate de ingrediente lipsă câștigă cea gătită mai des, deși e mai veche
    await prisma.recipe.update({ where: { id: noSalmon }, data: { cookedCount: 10 } });
    await prisma.recipe.update({ where: { id: noLentils }, data: { cookedCount: 5 } });

    const res = await search(`ids=${idsOf('tofu', 'creveți')}`).expect(200);
    const ours = [complete, noSalmon, noLentils, missingTwo, unrelated];
    const items = (res.body.items as FridgeItem[]).filter((r) => ours.includes(r.id));

    expect(items.map((r) => r.id)).toEqual([complete, noSalmon, noLentils, missingTwo]);
    expect(items.map((r) => r.missingCount)).toEqual([0, 1, 1, 2]);
    expect(items.map((r) => r.missing.map((m) => m.name))).toEqual([[], ['somon'], ['linte'], ['somon', 'linte']]);
    expect(items[1].missing[0].id).toBe(ing.somon);
    expect(items[0]).toMatchObject({ title: 'Frigider: complet', cookedCount: 0, author: { username: author.user.username } });
  });

  it('filtrează după dificultate, timp și categorie', async () => {
    const easyQuick = await publish('Frigider: ușor și rapid', ['migdale'], { difficulty: 'EASY', prepMinutes: 20 });
    await publish('Frigider: greu și rapid', ['migdale'], { difficulty: 'HARD', prepMinutes: 20 });
    await publish('Frigider: ușor și lent', ['migdale'], { difficulty: 'EASY', prepMinutes: 90 });
    const otherCategory = await publish('Frigider: altă categorie', ['migdale'], { categoryId: otherCategoryId });

    const quick = await search(`ids=${ing.migdale}&difficulty=EASY&maxMinutes=30&categoryId=${categoryId}`).expect(200);
    expect(quick.body.items.map((r: FridgeItem) => r.id)).toEqual([easyQuick]);
    expect(quick.body.total).toBe(1);

    const byCategory = await search(`ids=${ing.migdale}&categoryId=${otherCategoryId}`).expect(200);
    expect(byCategory.body.items.map((r: FridgeItem) => r.id)).toEqual([otherCategory]);

    await search(`ids=${ing.migdale}&difficulty=FOARTE_GREU`).expect(400);
  });

  it('ignoră rețetele private, nelistate, ascunse și șterse, chiar și pentru autor', async () => {
    const visible = await publish('Frigider: publică', ['stafide']);
    await publish('Frigider: privată', ['stafide'], { visibility: 'PRIVATE' });
    await publish('Frigider: nelistată', ['stafide'], { visibility: 'UNLISTED' });
    const hidden = await publish('Frigider: ascunsă', ['stafide']);
    await prisma.recipe.update({ where: { id: hidden }, data: { status: 'HIDDEN' } });
    const deleted = await publish('Frigider: ștearsă', ['stafide']);
    await api().delete(`/api/v1/recipes/${deleted}`).set(bearer(author.token)).expect(204);

    const res = await search(`ids=${ing.stafide}`).set(bearer(author.token)).expect(200);
    expect(res.body.items.map((r: FridgeItem) => r.id)).toEqual([visible]);
    expect(res.body.total).toBe(1);
  });

  it('paginează și întoarce totalul corect', async () => {
    const created = [
      await publish('Frigider: năut A', ['năut']),
      await publish('Frigider: năut B', ['năut']),
      await publish('Frigider: năut C', ['năut']),
    ];

    const first = await search(`ids=${ing['năut']}&pageSize=2&page=1`).expect(200);
    const second = await search(`ids=${ing['năut']}&pageSize=2&page=2`).expect(200);
    expect(first.body).toMatchObject({ page: 1, pageSize: 2, total: 3 });
    expect(second.body).toMatchObject({ page: 2, pageSize: 2, total: 3 });
    expect(first.body.items).toHaveLength(2);
    const seen = [...first.body.items, ...second.body.items].map((r: FridgeItem) => r.id);
    expect(seen.sort()).toEqual([...created].sort());

    const past = await search(`ids=${ing['năut']}&pageSize=2&page=5`).expect(200);
    expect(past.body).toMatchObject({ items: [], total: 3 });

    const nothing = await search('ids=999999').expect(200);
    expect(nothing.body).toMatchObject({ items: [], total: 0 });
  });

  it('validează lista de ingrediente', async () => {
    const missing = await search('').expect(400);
    expect(missing.body.error.details.ids).toEqual(['Alege cel puțin un ingredient']);

    const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1).join(',');
    for (const q of ['ids=', 'ids=abc', 'ids=1,x', 'ids=1,,2', 'ids=0', 'ids=-1', 'ids=1.5', 'ids=1,1', `ids=${range(31)}`, 'ids=1&ids=2']) {
      const res = await search(q).expect(400);
      expect(res.body.error.details.ids, q).toHaveLength(1);
    }
    await search(`ids=${range(30)}`).expect(200);
    await search(`ids=${encodeURIComponent(` ${ing.tofu} , ${ing['creveți']} `)}`).expect(200);
  });

  it('catalogul întoarce ingredientele după id, pentru linkurile /search?ing=… din client', async () => {
    const res = await api().get(`/api/v1/ingredients?ids=${idsOf('sare', 'tofu', 'creveți')}`).expect(200);
    expect(res.body.items.map((i: { name: string }) => i.name).sort()).toEqual(['creveți', 'sare', 'tofu']);
    expect(res.body.items.find((i: { name: string }) => i.name === 'sare').isStaple).toBe(true);
    await api().get('/api/v1/ingredients?ids=abc').expect(400);
  });
});
