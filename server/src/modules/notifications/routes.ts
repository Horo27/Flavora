import { Router } from 'express';
import { requireAuth, requireAuthAllowSuspended } from '../../middleware/auth.js';
import { MarkReadBody, NotificationsQuery } from './schemas.js';
import * as notifications from './service.js';

/** Montat la /api/v1/notifications. */
const router = Router();

router.get('/', requireAuth, async (req, res) => {
  res.json(await notifications.listNotifications(req.user!.id, NotificationsQuery.parse(req.query)));
});

/** Pentru clopoțel: clientul îl interoghează periodic, deci e cât se poate de ieftin. */
router.get('/unread-count', requireAuth, async (req, res) => {
  res.json({ unreadCount: await notifications.unreadCount(req.user!.id) });
});

/** Și un cont suspendat își poate marca notificările ca citite: tocmai a primit una despre suspendare. */
router.post('/read', requireAuthAllowSuspended, async (req, res) => {
  res.json(await notifications.markRead(req.user!.id, MarkReadBody.parse(req.body ?? {})));
});

export default router;
