import { Router } from 'express';
import { assertImageSignature, imageUpload } from '../../lib/upload.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { CookedBody, CookLogsQuery } from './schemas.js';
import * as cooking from './service.js';

/** Montat la /api/v1, deci căile sunt complete. */
const router = Router();

router.post('/recipes/:id/cooked', requireAuth, imageUpload.single('image'), async (req, res) => {
  const input = CookedBody.parse(req.body ?? {});
  if (req.file) assertImageSignature(req.file.buffer, req.file.mimetype);
  res.status(201).json(await cooking.logCook(req.params.id as string, req.user!.id, input, req.file));
});

router.get('/recipes/:id/cooked', optionalAuth, async (req, res) => {
  res.json(await cooking.listCookLogs(req.params.id as string, req.user, CookLogsQuery.parse(req.query)));
});

router.delete('/cooked/:id', requireAuth, async (req, res) => {
  await cooking.deleteCookLog(req.params.id as string, req.user!);
  res.status(204).end();
});

export default router;
