import { beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { countText } from '../../lib/text.js';
import { api, bearer, registerUser } from '../../test/helpers.js';

const DEMO_PASSWORD = 'Flavora2026';

async function loginAs(username: string) {
  const res = await api().post('/api/v1/auth/login').send({ identifier: username, password: DEMO_PASSWORD }).expect(200);
  return { token: res.body.accessToken as string, user: res.body.user as { id: string; username: string } };
}

let admin: Awaited<ReturnType<typeof loginAs>>;
const as = (token: string) => ({
  get: (path: string) => api().get(`/api/v1/admin${path}`).set(bearer(token)),
  post: (path: string, body: object = {}) => api().post(`/api/v1/admin${path}`).set(bearer(token)).send(body),
  patch: (path: string, body: object) => api().patch(`/api/v1/admin${path}`).set(bearer(token)).send(body),
  delete: (path: string) => api().delete(`/api/v1/admin${path}`).set(bearer(token)),
});
const lastAudit = (action: string, targetId: string) =>
  prisma.auditLog.findFirst({ where: { action, targetId }, orderBy: { createdAt: 'desc' } });

beforeAll(async () => {
  admin = await loginAs('admin');
});

describe('Panoul administratorului: acces', () => {
  it('doar ADMIN: USER și INFLUENCER primesc 403, fără cont 401', async () => {
    const user = await registerUser();
    const influencer = await registerUser();
    await prisma.user.update({ where: { id: influencer.user.id }, data: { role: 'INFLUENCER' } });
    for (const token of [user.token, influencer.token]) {
      await as(token).get('/users').expect(403);
      await as(token).get('/audit').expect(403);
      await as(token).post('/categories', { name: 'Interzisă' }).expect(403);
    }
    await api().get('/api/v1/admin/users').expect(401);
  });
});

describe('Conturi (A1)', () => {
  it('caută după nume și arată e-mailul, rolul, rangul și punctele; conturile șterse nu apar', async () => {
    const res = await as(admin.token).get('/users?q=CRISTI').expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ username: 'cristina', email: 'cristina@demo.flavora.ro', role: 'USER', rank: 'BUCATAR_SEF', rankLabel: 'Bucătar-șef', points: 2400, suspendedUntil: null });
    expect(res.body.items[0].passwordHash).toBeUndefined();

    const gone = await registerUser({ displayName: 'Cont de șters' });
    await api().delete('/api/v1/users/me').set(bearer(gone.token)).send({ password: gone.input.password }).expect(204);
    expect((await as(admin.token).get(`/users?q=${gone.user.username}`).expect(200)).body.total).toBe(0);
  });

  it('numirea ca Influencer: refuzată sub Bucătar-șef, reușită și auditată pentru Cristina, apoi retrasă', async () => {
    const ana = await prisma.user.findFirstOrThrow({ where: { username: 'ana' } });
    const refused = await as(admin.token).patch(`/users/${ana.id}/role`, { role: 'INFLUENCER' }).expect(400);
    // punctele Anei pot crește în alte teste (aprecieri), dar rămâne sub Bucătar-șef
    expect(refused.body.error.message).toBe(`Rolul de Influencer se dă doar de la rangul Bucătar-șef (2000 de puncte). Ana are rangul Bucătar, cu ${countText(ana.points, 'punct', 'puncte')}.`);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).role).toBe('USER');

    const cristina = await loginAs('cristina');
    await api().get('/api/v1/moderation/reports').set(bearer(cristina.token)).expect(403);
    const res = await as(admin.token).patch(`/users/${cristina.user.id}/role`, { role: 'INFLUENCER' }).expect(200);
    expect(res.body.user).toMatchObject({ username: 'cristina', role: 'INFLUENCER' });
    // rolul se citește din DB la fiecare cerere: are efect imediat, fără o nouă autentificare
    await api().get('/api/v1/moderation/reports').set(bearer(cristina.token)).expect(200);
    expect(await lastAudit('ROLE_CHANGED', cristina.user.id)).toMatchObject({ actorId: admin.user.id, targetType: 'User', metadata: { from: 'USER', to: 'INFLUENCER' } });

    // același rol încă o dată: nimic nou în jurnal
    await as(admin.token).patch(`/users/${cristina.user.id}/role`, { role: 'INFLUENCER' }).expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'ROLE_CHANGED', targetId: cristina.user.id } })).toBe(1);

    await as(admin.token).patch(`/users/${cristina.user.id}/role`, { role: 'USER' }).expect(200);
    expect(await lastAudit('ROLE_CHANGED', cristina.user.id)).toMatchObject({ metadata: { from: 'INFLUENCER', to: 'USER' } });
    await api().get('/api/v1/moderation/reports').set(bearer(cristina.token)).expect(403);
  });

  it('rolul ADMIN nu se acordă și nu se retrage din aplicație', async () => {
    const user = await registerUser();
    await as(admin.token).patch(`/users/${user.user.id}/role`, { role: 'ADMIN' }).expect(400);
    const res = await as(admin.token).patch(`/users/${admin.user.id}/role`, { role: 'USER' }).expect(403);
    expect(res.body.error.message).toBe('Rolul unui administrator nu se schimbă din aplicație');
    await as(admin.token).patch('/users/nu-exista/role', { role: 'INFLUENCER' }).expect(404);
  });

  it('suspendarea și ridicarea ei, cu motiv și în jurnal', async () => {
    const user = await registerUser();
    await as(admin.token).post(`/users/${user.user.id}/suspension`, { days: 0, reason: 'Spam repetat în comentarii' }).expect(400);
    await as(admin.token).post(`/users/${user.user.id}/suspension`, { days: 3, reason: 'scurt' }).expect(400);

    const before = Date.now();
    const res = await as(admin.token).post(`/users/${user.user.id}/suspension`, { days: 3, reason: 'Spam repetat în comentarii' }).expect(200);
    const until = new Date(res.body.user.suspendedUntil).getTime();
    expect(until - before).toBeGreaterThanOrEqual(3 * 24 * 3600 * 1000 - 1000);
    expect(until - before).toBeLessThan(3 * 24 * 3600 * 1000 + 60_000);
    const write = await api().patch('/api/v1/users/me').set(bearer(user.token)).send({ bio: 'Nu merge' }).expect(403);
    expect(write.body.error.code).toBe('SUSPENDED');
    expect(await lastAudit('USER_SUSPENDED', user.user.id)).toMatchObject({ actorId: admin.user.id, metadata: { days: 3, reason: 'Spam repetat în comentarii' } });

    // adminul poate și scurta o suspendare
    const shorter = await as(admin.token).post(`/users/${user.user.id}/suspension`, { days: 1, reason: 'Am revenit asupra duratei' }).expect(200);
    expect(new Date(shorter.body.user.suspendedUntil).getTime()).toBeLessThan(until);

    const lifted = await as(admin.token).delete(`/users/${user.user.id}/suspension`).expect(200);
    expect(lifted.body.user.suspendedUntil).toBeNull();
    await api().patch('/api/v1/users/me').set(bearer(user.token)).send({ bio: 'Merge din nou' }).expect(200);
    expect(await lastAudit('USER_UNSUSPENDED', user.user.id)).toMatchObject({ actorId: admin.user.id });

    // a doua ridicare nu schimbă nimic și nu mai scrie în jurnal
    await as(admin.token).delete(`/users/${user.user.id}/suspension`).expect(200);
    expect(await prisma.auditLog.count({ where: { action: 'USER_UNSUSPENDED', targetId: user.user.id } })).toBe(1);
  });

  it('un administrator nu poate fi suspendat', async () => {
    const other = await registerUser();
    await prisma.user.update({ where: { id: other.user.id }, data: { role: 'ADMIN' } });
    const res = await as(admin.token).post(`/users/${other.user.id}/suspension`, { days: 2, reason: 'Test pentru administratori' }).expect(403);
    expect(res.body.error.message).toBe('Un administrator nu poate fi suspendat');
    await as(admin.token).post(`/users/${admin.user.id}/suspension`, { days: 2, reason: 'Test pentru administratori' }).expect(403);
  });
});

describe('Catalog (A2)', () => {
  it('categorii: creare cu slug, duplicat 409 (și fără diacritice), redenumire, ștergere; folosită → 409', async () => {
    const created = await as(admin.token).post('/categories', { name: '  Băuturi reci ' }).expect(201);
    expect(created.body.item).toMatchObject({ name: 'Băuturi reci', slug: 'bauturi-reci', recipesCount: 0 });
    const id = created.body.item.id as number;

    expect((await as(admin.token).post('/categories', { name: 'bauturi RECI' }).expect(409)).body.error.message).toBe('Există deja o categorie cu acest nume');
    await as(admin.token).post('/categories', { name: '!!' }).expect(400);

    const renamed = await as(admin.token).patch(`/categories/${id}`, { name: 'Băuturi răcoritoare' }).expect(200);
    expect(renamed.body.item).toMatchObject({ name: 'Băuturi răcoritoare', slug: 'bauturi-racoritoare' });
    expect((await api().get('/api/v1/categories')).body.items.map((c: { name: string }) => c.name)).toContain('Băuturi răcoritoare');
    await as(admin.token).patch('/categories/999999', { name: 'Nu există' }).expect(404);
    await as(admin.token).patch('/categories/abc', { name: 'Nu există' }).expect(404);

    await as(admin.token).delete(`/categories/${id}`).expect(204);
    expect(await prisma.category.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.auditLog.findMany({ where: { targetType: 'Category', targetId: String(id) }, orderBy: { createdAt: 'asc' }, select: { action: true } })).toEqual([
      { action: 'CATALOG_CREATED' }, { action: 'CATALOG_UPDATED' }, { action: 'CATALOG_DELETED' },
    ]);

    const used = await prisma.category.findFirstOrThrow({ where: { name: 'Mic dejun' }, include: { _count: { select: { recipes: true } } } });
    const res = await as(admin.token).delete(`/categories/${used.id}`).expect(409);
    expect(res.body.error.message).toBe(`Categoria este folosită în ${countText(used._count.recipes, 'rețetă', 'rețete')}`);
  });

  it('tehnici: o tehnică nouă primește cele trei insigne; redenumirea le actualizează; folosită → 409', async () => {
    const created = await as(admin.token).post('/techniques', { name: 'Afumare', description: 'Aromă de fum, la rece sau la cald' }).expect(201);
    const id = created.body.item.id as number;
    expect(created.body.item).toMatchObject({ name: 'Afumare', slug: 'afumare', description: 'Aromă de fum, la rece sau la cald' });
    const badges = await prisma.badge.findMany({ where: { techniqueId: id }, orderBy: { threshold: 'asc' } });
    expect(badges.map((b) => [b.tier, b.name, b.threshold])).toEqual([
      ['BRONZE', 'Afumare – bronz', 1], ['SILVER', 'Afumare – argint', 5], ['GOLD', 'Afumare – aur', 15],
    ]);
    expect(badges[0].description).toBe('1 rețetă gătită cu tehnica „Afumare”');

    await as(admin.token).patch(`/techniques/${id}`, { name: 'Afumare la rece', description: null }).expect(200);
    expect((await prisma.badge.findFirstOrThrow({ where: { techniqueId: id, tier: 'GOLD' } })).name).toBe('Afumare la rece – aur');
    expect((await prisma.technique.findUniqueOrThrow({ where: { id } })).description).toBeNull();

    await as(admin.token).delete(`/techniques/${id}`).expect(204);
    expect(await prisma.badge.count({ where: { techniqueId: id } })).toBe(0);

    const used = await prisma.technique.findFirstOrThrow({ where: { name: 'Fierbere' } });
    expect((await as(admin.token).delete(`/techniques/${used.id}`).expect(409)).body.error.message).toMatch(/^Tehnica este folosită în \d+ (de )?rețet/);
  });

  it('ingrediente: căutare, câmpurile de conversie, validare, ștergere; folosit → 409', async () => {
    await as(admin.token).post('/ingredients', { name: 'Sirop de arțar', gramsPerMl: -1 }).expect(400);
    const created = await as(admin.token).post('/ingredients', { name: 'Sirop de arțar', gramsPerMl: 1.37 }).expect(201);
    expect(created.body.item).toMatchObject({ name: 'Sirop de arțar', slug: 'sirop-de-artar', isStaple: false, gramsPerMl: 1.37, gramsPerPiece: null, recipesCount: 0 });
    const id = created.body.item.id as number;

    // căutarea merge și fără diacritice, iar ingredientul apare în autocomplete-ul public
    expect((await as(admin.token).get('/ingredients?q=artar').expect(200)).body.items.map((i: { id: number }) => i.id)).toContain(id);
    expect((await api().get('/api/v1/ingredients?q=sirop')).body.items.map((i: { id: number }) => i.id)).toContain(id);

    const updated = await as(admin.token).patch(`/ingredients/${id}`, { isStaple: true, gramsPerMl: null, gramsPerPiece: 15 }).expect(200);
    expect(updated.body.item).toMatchObject({ isStaple: true, gramsPerMl: null, gramsPerPiece: 15 });
    expect(await lastAudit('CATALOG_UPDATED', String(id))).toMatchObject({ metadata: { name: 'Sirop de arțar', changes: ['isStaple', 'gramsPerMl', 'gramsPerPiece'] } });
    await as(admin.token).post('/ingredients', { name: 'SIROP DE ARTAR' }).expect(409);
    await as(admin.token).delete(`/ingredients/${id}`).expect(204);

    const used = await prisma.ingredient.findFirstOrThrow({ where: { recipes: { some: {} } } });
    expect((await as(admin.token).delete(`/ingredients/${used.id}`).expect(409)).body.error.message).toMatch(/^Ingredientul este folosit în (1 rețetă|\d+ (de )?rețete)$/);
  });
});

describe('Jurnalul (Q8)', () => {
  it('cele mai noi intrări primele, cu numele celui care a acționat și ținta', async () => {
    const user = await registerUser({ displayName: 'Ținta Jurnalului' });
    await as(admin.token).post(`/users/${user.user.id}/suspension`, { days: 1, reason: 'Verificarea jurnalului' }).expect(200);
    const category = (await as(admin.token).post('/categories', { name: 'Categorie din jurnal' }).expect(201)).body.item;

    const res = await as(admin.token).get('/audit?pageSize=2').expect(200);
    expect(res.body.total).toBeGreaterThanOrEqual(2);
    const [newest, previous] = res.body.items;
    expect(newest).toMatchObject({ action: 'CATALOG_CREATED', actor: { username: 'admin', displayName: 'Administrator Flavora' }, target: { title: 'Categorie din jurnal' } });
    expect(previous).toMatchObject({
      action: 'USER_SUSPENDED',
      target: { title: 'Ținta Jurnalului', link: `/u/${user.user.username}` },
      metadata: { days: 1, reason: 'Verificarea jurnalului' },
    });
    // altfel ar deveni prima categorie din listă pentru testele de după
    await as(admin.token).delete(`/categories/${category.id}`).expect(204);
  });
});
