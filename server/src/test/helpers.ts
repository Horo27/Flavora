import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../app.js';

export const app = createApp();
export const api = () => request(app);

/** PNG valid de 1×1 pixeli, pentru testele de încărcare. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

export function newUserInput(overrides: Record<string, unknown> = {}) {
  const suffix = randomUUID().slice(0, 8);
  return {
    email: `test-${suffix}@example.com`,
    username: `test_${suffix}`,
    displayName: 'Utilizator Test',
    password: 'Parola123',
    birthDate: '2000-05-20',
    gdprConsent: true,
    ...overrides,
  };
}

/** Creează un cont și întoarce token-ul de acces și un agent care păstrează cookie-urile. */
export async function registerUser(overrides: Record<string, unknown> = {}) {
  const input = newUserInput(overrides);
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/register').send(input).expect(201);
  return { input, agent, token: res.body.accessToken as string, user: res.body.user as { id: string; username: string } };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
