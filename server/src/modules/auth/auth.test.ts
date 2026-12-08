import { describe, expect, it } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { api, bearer, newUserInput, registerUser } from '../../test/helpers.js';

describe('Autentificare (U1)', () => {
  it('creează un cont, setează cookie-ul de refresh și nu expune parola', async () => {
    const input = newUserInput();
    const res = await api().post('/api/v1/auth/register').send(input).expect(201);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ username: input.username, role: 'USER', rank: 'INCEPATOR', points: 0 });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(String(res.headers['set-cookie'])).toMatch(/flavora_rt=.*HttpOnly/);
    const stored = await prisma.user.findUniqueOrThrow({ where: { email: input.email } });
    expect(stored.passwordHash).not.toContain(input.password);
    expect(stored.gdprConsentAt).toBeInstanceOf(Date);
  });

  it('respinge utilizatorii sub 16 ani (GDPR art. 8)', async () => {
    const res = await api().post('/api/v1/auth/register').send(newUserInput({ birthDate: '2015-01-01' })).expect(400);
    expect(res.body.error.details.birthDate).toBeDefined();
  });

  it('cere consimțământul GDPR', async () => {
    await api().post('/api/v1/auth/register').send(newUserInput({ gdprConsent: false })).expect(400);
  });

  it('respinge parolele slabe și e-mailurile invalide', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send(newUserInput({ password: 'scurt', email: 'nu-e-email' }))
      .expect(400);
    expect(Object.keys(res.body.error.details)).toEqual(expect.arrayContaining(['password', 'email']));
  });

  it('nu permite două conturi cu același e-mail sau nume de utilizator', async () => {
    const { input } = await registerUser();
    await api().post('/api/v1/auth/register').send(newUserInput({ email: input.email })).expect(409);
    await api().post('/api/v1/auth/register').send(newUserInput({ username: input.username.toUpperCase() })).expect(409);
  });

  it('autentifică după e-mail sau nume de utilizator', async () => {
    const { input } = await registerUser();
    await api().post('/api/v1/auth/login').send({ identifier: input.email, password: input.password }).expect(200);
    await api().post('/api/v1/auth/login').send({ identifier: input.username, password: input.password }).expect(200);
    await api().post('/api/v1/auth/login').send({ identifier: input.email, password: 'Gresit123' }).expect(401);
  });

  it('/auth/me cere autentificare', async () => {
    await api().get('/api/v1/auth/me').expect(401);
    await api().get('/api/v1/auth/me').set(bearer('token-invalid')).expect(401);
    const { token, user } = await registerUser();
    const res = await api().get('/api/v1/auth/me').set(bearer(token)).expect(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('rotește refresh token-ul și revocă sesiunile la refolosirea unui token vechi', async () => {
    const { agent } = await registerUser();
    const first = await agent.post('/api/v1/auth/refresh').expect(200);
    expect(first.body.accessToken).toBeTypeOf('string');
    const oldCookie = String(first.headers['set-cookie']).split(';')[0];

    await agent.post('/api/v1/auth/refresh').expect(200); // rotește din nou; oldCookie devine revocat
    await api().post('/api/v1/auth/refresh').set('Cookie', oldCookie).expect(401);
    // detectarea refolosirii a revocat toate sesiunile, inclusiv cea curentă
    await agent.post('/api/v1/auth/refresh').expect(401);
  });

  it('logout invalidează sesiunea', async () => {
    const { agent } = await registerUser();
    await agent.post('/api/v1/auth/logout').expect(204);
    await agent.post('/api/v1/auth/refresh').expect(401);
  });
});
