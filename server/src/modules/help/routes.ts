import { Router } from 'express';
import { assertImageSignature, imageUpload } from '../../lib/upload.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { HelpAnswerBody, HelpListQuery, HelpRequestBody } from './schemas.js';
import * as help from './service.js';

/** Montat la /api/v1, deci căile sunt complete. */
const router = Router();

router.post('/recipes/:id/help', requireAuth, imageUpload.single('image'), async (req, res) => {
  const input = HelpRequestBody.parse(req.body ?? {});
  if (req.file) assertImageSignature(req.file.buffer, req.file.mimetype);
  res.status(201).json({ helpRequest: await help.createHelpRequest(req.params.id as string, req.user!.id, input, req.file) });
});

router.get('/recipes/:id/help', optionalAuth, async (req, res) => {
  res.json(await help.listHelpRequests(req.params.id as string, req.user, HelpListQuery.parse(req.query)));
});

router.post('/help/:id/answers', requireAuth, async (req, res) => {
  res.status(201).json({ answer: await help.answerHelpRequest(req.params.id as string, req.user!.id, HelpAnswerBody.parse(req.body)) });
});

router.post('/answers/:id/useful', requireAuth, async (req, res) => {
  res.json(await help.markUseful(req.params.id as string, req.user!.id));
});

export default router;
