import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { CollectionBody, CollectionRecipesQuery, CollectionsQuery } from './schemas.js';
import * as collections from './service.js';

/** Montat la /api/v1/collections. Toate rutele cer autentificare: colecțiile sunt private. */
const router = Router();

router.get('/', requireAuth, async (req, res) => {
  res.json(await collections.listCollections(req.user!.id, CollectionsQuery.parse(req.query).recipeId));
});

router.post('/', requireAuth, async (req, res) => {
  const { name } = CollectionBody.parse(req.body ?? {});
  res.status(201).json({ collection: await collections.createCollection(req.user!.id, name) });
});

router.get('/:id', requireAuth, async (req, res) => {
  res.json(await collections.getCollection(req.params.id as string, req.user!.id, CollectionRecipesQuery.parse(req.query)));
});

router.patch('/:id', requireAuth, async (req, res) => {
  const { name } = CollectionBody.parse(req.body ?? {});
  res.json({ collection: await collections.renameCollection(req.params.id as string, req.user!.id, name) });
});

router.delete('/:id', requireAuth, async (req, res) => {
  await collections.deleteCollection(req.params.id as string, req.user!.id);
  res.status(204).end();
});

router.put('/:id/items/:recipeId', requireAuth, async (req, res) => {
  await collections.addRecipe(req.params.id as string, req.user!.id, req.params.recipeId as string);
  res.status(204).end();
});

router.delete('/:id/items/:recipeId', requireAuth, async (req, res) => {
  await collections.removeRecipe(req.params.id as string, req.user!.id, req.params.recipeId as string);
  res.status(204).end();
});

export default router;
