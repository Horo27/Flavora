import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, registerUser, TINY_PNG } from '../../test/helpers.js';

let categoryId: number;
let ingredientId: number;

beforeAll(async () => {
  categoryId = (await api().get('/api/v1/categories')).body.items[0].id;
  ingredientId = (await api().get('/api/v1/ingredients?limit=1')).body.items[0].id;
});

const png = { filename: 'poza.png', contentType: 'image/png' };

async function createRecipe(token: string, title: string, visibility = 'PUBLIC') {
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

const follow = (token: string, userId: string) => api().put(`/api/v1/users/${userId}/follow`).set(bearer(token));
const unfollow = (token: string, userId: string) => api().delete(`/api/v1/users/${userId}/follow`).set(bearer(token));
const profile = (username: string, token?: string) => {
  const req = api().get(`/api/v1/users/${username}`);
  return token ? req.set(bearer(token)) : req;
};
const cook = (token: string, recipeId: string, outcome: 'SUCCESS' | 'FAILED' = 'SUCCESS') => {
  const req = api().post(`/api/v1/recipes/${recipeId}/cooked`).set(bearer(token)).field('outcome', outcome);
  return outcome === 'SUCCESS' ? req.attach('image', TINY_PNG, png) : req.field('note', 'Nu a ieșit deloc cum trebuia');
};
const feed = (token: string, query = '') => api().get(`/api/v1/feed${query}`).set(bearer(token));

type Item = { kind: 'RECIPE' | 'COOKED'; id: string; recipe: { id: string; title: string }; cookLog?: { author: { id: string } } };

describe('Urmărirea (U8)', () => {
  it('urmărire și renunțare idempotente; numărul de urmăritori și followedByMe pe profil', async () => {
    const chef = await registerUser();
    const fan = await registerUser();

    expect((await follow(fan.token, chef.user.id).expect(200)).body).toEqual({ following: true, followersCount: 1 });
    expect((await follow(fan.token, chef.user.id).expect(200)).body).toEqual({ following: true, followersCount: 1 });

    expect((await profile(chef.user.username, fan.token).expect(200)).body.user).toMatchObject({ followersCount: 1, followedByMe: true });
    expect((await profile(chef.user.username).expect(200)).body.user.followedByMe).toBe(false);
    expect((await profile(chef.user.username, chef.token).expect(200)).body.user.followedByMe).toBe(false);
    expect((await profile(fan.user.username).expect(200)).body.user.followingCount).toBe(1);

    expect((await unfollow(fan.token, chef.user.id).expect(200)).body).toEqual({ following: false, followersCount: 0 });
    expect((await unfollow(fan.token, chef.user.id).expect(200)).body).toEqual({ following: false, followersCount: 0 });
    expect((await profile(chef.user.username, fan.token).expect(200)).body.user.followedByMe).toBe(false);
  });

  it('nu te poți urmări pe tine; utilizator inexistent sau șters 404; fără cont 401', async () => {
    const me = await registerUser();
    const gone = await registerUser();
    await prisma.user.update({ where: { id: gone.user.id }, data: { deletedAt: new Date() } });

    expect((await follow(me.token, me.user.id).expect(400)).body.error.message).toBe('Nu te poți urmări pe tine');
    await follow(me.token, gone.user.id).expect(404);
    await follow(me.token, '00000000-0000-4000-8000-000000000000').expect(404);
    await api().put(`/api/v1/users/${me.user.id}/follow`).expect(401);
    await api().get('/api/v1/feed').expect(401);
  });

  it('cel urmărit e notificat o singură dată, chiar dacă urmărirea se reia', async () => {
    const chef = await registerUser();
    const fan = await registerUser({ displayName: 'Mihai Fanul' });
    await follow(fan.token, chef.user.id).expect(200);
    await unfollow(fan.token, chef.user.id).expect(200);
    await follow(fan.token, chef.user.id).expect(200);

    const got = await prisma.notification.findMany({ where: { userId: chef.user.id } });
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ type: 'FOLLOW', link: `/u/${fan.user.username}` });
    expect(got[0].message).toMatch(/^Mihai Fanul te urmărește acum/);
  });

  it('o rețetă publică nouă își anunță urmăritorii; una privată abia când devine publică, și o singură dată', async () => {
    const chef = await registerUser({ displayName: 'Ana' });
    const fan = await registerUser();
    const other = await registerUser();
    await follow(fan.token, chef.user.id).expect(200);
    await follow(other.token, chef.user.id).expect(200);
    await unfollow(other.token, chef.user.id).expect(200);

    const publicId = await createRecipe(chef.token, 'Plăcintă cu mere');
    const privateId = await createRecipe(chef.token, 'Ciorbă în lucru', 'PRIVATE');
    const newRecipes = () => prisma.notification.findMany({ where: { userId: fan.user.id, type: 'NEW_RECIPE' }, orderBy: { createdAt: 'asc' } });

    expect((await newRecipes()).map((n) => [n.message, n.link])).toEqual([['Ana a publicat o rețetă nouă: „Plăcintă cu mere”.', `/recipes/${publicId}`]]);
    expect(await prisma.notification.count({ where: { userId: other.user.id, type: 'NEW_RECIPE' } })).toBe(0);

    const setVisibility = (visibility: string) => api().patch(`/api/v1/recipes/${privateId}`).set(bearer(chef.token)).send({ visibility }).expect(200);
    await setVisibility('PUBLIC');
    await setVisibility('PRIVATE');
    await setVisibility('PUBLIC');
    expect((await newRecipes()).map((n) => n.link)).toEqual([`/recipes/${publicId}`, `/recipes/${privateId}`]);
  });
});

describe('Fluxul personalizat (U8)', () => {
  it('rețetele publice și „Am gătit-o”-urile reușite ale celor urmăriți, cele mai noi primele', async () => {
    const chef = await registerUser();
    const stranger = await registerUser();
    const fan = await registerUser();
    await follow(fan.token, chef.user.id).expect(200);

    const strangerRecipe = await createRecipe(stranger.token, 'Rețeta unui necunoscut');
    const chefRecipe = await createRecipe(chef.token, 'Rețeta bucătarului');
    await createRecipe(chef.token, 'Rețetă privată', 'PRIVATE');
    await createRecipe(chef.token, 'Rețetă doar cu link', 'UNLISTED');
    const cooked = (await cook(chef.token, strangerRecipe).expect(201)).body.cookLog.id;
    await cook(chef.token, strangerRecipe, 'FAILED').expect(201);
    const hidden = (await cook(chef.token, chefRecipe).expect(201)).body.cookLog.id;
    await prisma.cookLog.update({ where: { id: hidden }, data: { status: 'HIDDEN' } });
    await cook(stranger.token, chefRecipe).expect(201); // gătit de un necunoscut: nu apare

    const res = await feed(fan.token).expect(200);
    expect(res.body.followingCount).toBe(1);
    expect(res.body.nextCursor).toBeNull();
    expect(res.body.items.map((i: Item) => [i.kind, i.id])).toEqual([
      ['COOKED', cooked],
      ['RECIPE', chefRecipe],
    ]);
    const [c] = res.body.items;
    expect(c.recipe).toMatchObject({ id: strangerRecipe, title: 'Rețeta unui necunoscut' });
    expect(c.cookLog).toMatchObject({ id: cooked, outcome: 'SUCCESS', author: { id: chef.user.id } });
    expect(c.cookLog.photoUrl).toMatch(/\/uploads\/cooked\//);

    // „Am gătit-o”-ul pe o rețetă care între timp a devenit privată dispare din flux
    await prisma.recipe.update({ where: { id: strangerRecipe }, data: { visibility: 'PRIVATE' } });
    expect((await feed(fan.token).expect(200)).body.items.map((i: Item) => i.id)).toEqual([chefRecipe]);

    // fără nimeni urmărit: flux gol
    const loner = await registerUser();
    expect((await feed(loner.token).expect(200)).body).toEqual({ items: [], nextCursor: null, followingCount: 0 });
  });

  it('paginarea după cursor parcurge totul o singură dată, inclusiv la aceeași secundă', async () => {
    const chef = await registerUser();
    const fan = await registerUser();
    await follow(fan.token, chef.user.id).expect(200);
    const base = await createRecipe(chef.token, 'Baza');

    const recipes: string[] = [];
    const logs: string[] = [];
    for (let i = 0; i < 4; i++) recipes.push(await createRecipe(chef.token, `Rețeta ${i}`));
    for (let i = 0; i < 3; i++) logs.push((await cook(chef.token, base).expect(201)).body.cookLog.id);

    // o rețetă și două „Am gătit-o” la exact același moment, ca să verificăm departajarea
    const t = new Date('2026-01-15T10:00:00Z');
    await prisma.recipe.updateMany({ where: { id: { in: [recipes[0], recipes[1]] } }, data: { createdAt: t } });
    await prisma.cookLog.updateMany({ where: { id: { in: [logs[0], logs[1]] } }, data: { createdAt: t } });

    const all = (await feed(fan.token, '?limit=30').expect(200)).body.items as Item[];
    expect(all).toHaveLength(8);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = (await feed(fan.token, `?limit=3${cursor ? `&cursor=${cursor}` : ''}`).expect(200)).body as {
        items: Item[];
        nextCursor: string | null;
      };
      expect(page.items.length).toBeLessThanOrEqual(3);
      seen.push(...page.items.map((i) => `${i.kind}:${i.id}`));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual(all.map((i) => `${i.kind}:${i.id}`));

    // la aceeași secundă: întâi rețetele, apoi „Am gătit-o”-urile
    const sameSecond = seen.filter((k) => [recipes[0], recipes[1], logs[0], logs[1]].some((id) => k.endsWith(id)));
    expect(sameSecond.map((k) => k.split(':')[0])).toEqual(['RECIPE', 'RECIPE', 'COOKED', 'COOKED']);
    expect(seen.slice(-4)).toEqual(sameSecond); // cele mai vechi, deci la final

    await feed(fan.token, '?cursor=stricat').expect(400);
    await feed(fan.token, '?limit=31').expect(400);
  });
});
