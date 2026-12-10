import { Router } from 'express';
import { optionalAuth, requireAuth, requireAuthAllowSuspended } from '../../middleware/auth.js';
import { badRequest } from '../../lib/errors.js';
import { assertImageSignature, imageUpload } from '../../lib/upload.js';
import { ChangePasswordBody, DeleteAccountBody, UpdateProfileBody } from './schemas.js';
import { toPrivateUser, toPublicUser } from './serializers.js';
import * as users from './service.js';
import { REFRESH_COOKIE } from '../auth/routes.js';
import { isFollowing } from '../follows/service.js';
import { getProgress } from '../gamification/progress.js';

const router = Router();

router.patch('/me', requireAuth, async (req, res) => {
  const user = await users.updateProfile(req.user!.id, UpdateProfileBody.parse(req.body));
  res.json({ user: toPrivateUser(user) });
});

router.post('/me/password', requireAuth, async (req, res) => {
  await users.changePassword(req.user!.id, ChangePasswordBody.parse(req.body));
  res.status(204).end();
});

router.post('/me/avatar', requireAuth, imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Lipsește imaginea (câmpul „image”)');
  assertImageSignature(req.file.buffer, req.file.mimetype);
  const user = await users.setAvatar(req.user!.id, req.file);
  res.json({ user: toPrivateUser(user) });
});

// Și un cont suspendat își poate șterge contul (GDPR).
router.delete('/me', requireAuthAllowSuspended, async (req, res) => {
  const { password } = DeleteAccountBody.parse(req.body);
  await users.deleteAccount(req.user!.id, password);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  res.status(204).end();
});

// Înainte de /:username, altfel „me” ar fi tratat ca nume de utilizator.
router.get('/me/progress', requireAuth, async (req, res) => {
  res.json({ progress: await getProgress(req.user!.id) });
});

router.get('/:username', optionalAuth, async (req, res) => {
  const u = await users.getPublicProfile(req.params.username as string);
  res.json({
    user: {
      ...toPublicUser(u),
      points: u.points,
      createdAt: u.createdAt,
      recipesCount: u._count.recipes,
      followersCount: u._count.followers,
      followingCount: u._count.following,
      /** false pentru vizitatori și pe profilul propriu (U8) */
      followedByMe: await isFollowing(req.user?.id, u.id),
      badges: u.badges.map((b) => ({ id: b.badge.id, name: b.badge.name, tier: b.badge.tier, awardedAt: b.awardedAt })),
    },
  });
});

export default router;
