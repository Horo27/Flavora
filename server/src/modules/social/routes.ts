import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { CommentBody, CommentsQuery } from './schemas.js';
import * as social from './service.js';

/** Montat la /api/v1, deci căile sunt complete. */
const router = Router();

router.put('/recipes/:id/like', requireAuth, async (req, res) => {
  res.json(await social.likeRecipe(req.params.id as string, req.user!.id));
});

router.delete('/recipes/:id/like', requireAuth, async (req, res) => {
  res.json(await social.unlikeRecipe(req.params.id as string, req.user!.id));
});

router.get('/recipes/:id/comments', optionalAuth, async (req, res) => {
  res.json(await social.listComments(req.params.id as string, req.user, CommentsQuery.parse(req.query)));
});

router.post('/recipes/:id/comments', requireAuth, async (req, res) => {
  res.status(201).json({ comment: await social.createComment(req.params.id as string, req.user!.id, CommentBody.parse(req.body ?? {})) });
});

router.delete('/comments/:id', requireAuth, async (req, res) => {
  await social.deleteComment(req.params.id as string, req.user!);
  res.status(204).end();
});

export default router;
