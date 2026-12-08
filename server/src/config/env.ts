import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

// În teste se încarcă .env.test (vezi vitest.config.ts); altfel .env.
// .env.test.local (ignorat de git) are prioritate, ex. dacă portul 5432 e ocupat local.
loadDotenv({ path: process.env.NODE_ENV === 'test' ? ['.env.test.local', '.env.test'] : '.env', quiet: true });

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CLIENT_ORIGIN: z.string().default('http://localhost:4200'),
  STORAGE_DRIVER: z.enum(['local', 'cloudinary']).default('local'),
  PUBLIC_BASE_URL: z.string().default('http://localhost:3000'),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Variabile de mediu invalide:', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
