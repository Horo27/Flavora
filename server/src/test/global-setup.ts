import { execSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { config } from 'dotenv';
import pg from 'pg';

/** Aplică migrațiile pe baza de test, o golește și rulează seed-ul. */
export default async function setup() {
  // .env.test.local (ignorat de git) are prioritate față de .env.test, ca în src/config/env.ts
  const testEnv = config({ path: ['.env.test.local', '.env.test'], quiet: true }).parsed ?? {};
  const url = testEnv.DATABASE_URL ?? '';
  const dbName = new URL(url).pathname.slice(1);
  if (!dbName.endsWith('_test')) throw new Error(`Refuz să golesc baza de date „${dbName}”: nu se termină în _test`);

  const childEnv = { ...process.env, ...testEnv, NODE_ENV: 'test' };
  execSync('npx prisma migrate deploy', { env: childEnv, stdio: 'pipe' });

  const client = new pg.Client({ connectionString: url.split('?')[0] });
  await client.connect();
  const { rows } = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );
  if (rows.length) {
    await client.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  }
  await client.end();

  execSync('npx tsx prisma/seed.ts', { env: childEnv, stdio: 'pipe' });

  return async () => {
    await rm('uploads-test', { recursive: true, force: true });
  };
}
