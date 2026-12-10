import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { FeedQuery } from './schemas.js';
import * as follows from './service.js';

/** Montat la /api/v1, deci căile sunt complete. */
const router = Router();

router.put('/users/:id/follow', requireAuth, async (req, res) => {
  res.json(await follows.follow(req.user!.id, req.params.id as string));
});

router.delete('/users/:id/follow', requireAuth, async (req, res) => {
  res.json(await follows.unfollow(req.user!.id, req.params.id as string));
});

router.get('/feed', requireAuth, async (req, res) => {
  res.json(await follows.getFeed(req.user!.id, FeedQuery.parse(req.query)));
});

export default router;
