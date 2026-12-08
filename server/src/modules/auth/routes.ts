import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { env, isProd } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { notFound } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { toPrivateUser } from '../users/serializers.js';
import { LoginBody, RegisterBody } from './schemas.js';
import * as auth from './service.js';

export const REFRESH_COOKIE = 'flavora_rt';
const COOKIE_PATH = '/api/v1/auth';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Prea multe încercări, reîncearcă peste câteva minute' } },
});

function sendSession(res: Response, session: Awaited<ReturnType<typeof auth.login>>, status = 200) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: COOKIE_PATH,
    expires: session.refreshExpiresAt,
  });
  res.status(status).json({ accessToken: session.accessToken, user: session.user });
}

router.post('/register', authLimiter, async (req, res) => {
  sendSession(res, await auth.register(RegisterBody.parse(req.body)), 201);
});

router.post('/login', authLimiter, async (req, res) => {
  sendSession(res, await auth.login(LoginBody.parse(req.body)));
});

router.post('/refresh', async (req, res) => {
  sendSession(res, await auth.refresh(req.cookies?.[REFRESH_COOKIE]));
});

router.post('/logout', async (req, res) => {
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
  res.status(204).end();
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) throw notFound();
  res.json({ user: toPrivateUser(user) });
});

export default router;
