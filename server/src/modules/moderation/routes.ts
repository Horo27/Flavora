import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { DecisionBody, QueueQuery } from './schemas.js';
import * as moderation from './service.js';

/** Montat la /api/v1/moderation. Doar Influencerii (moderatorii) și administratorii. */
const router = Router();
router.use(requireAuth, requireRole('INFLUENCER', 'ADMIN'));

router.get('/reports', async (req, res) => {
  res.json(await moderation.listQueue(QueueQuery.parse(req.query)));
});

router.post('/reports/:id/decision', async (req, res) => {
  res.json(await moderation.decide(req.params.id as string, req.user!, DecisionBody.parse(req.body ?? {})));
});

export default router;
