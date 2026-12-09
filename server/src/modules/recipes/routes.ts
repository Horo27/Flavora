import { Router } from 'express';
import { badRequest } from '../../lib/errors.js';
import { assertImageSignature, imageUpload } from '../../lib/upload.js';
import { optionalAuth, requireAuth } from '../../middleware/auth.js';
import { ByIngredientsQuery, CreateRecipeBody, GetRecipeQuery, ListRecipesQuery, UpdateRecipeBody } from './schemas.js';
import * as recipes from './service.js';

const router = Router();

router.get('/', optionalAuth, async (req, res) => {
  res.json(await recipes.listRecipes(ListRecipesQuery.parse(req.query), req.user));
});

// „Ce am în frigider” (U3). Trebuie înaintea lui /:id, altfel „by-ingredients” e tratat ca id
router.get('/by-ingredients', optionalAuth, async (req, res) => {
  res.json(await recipes.listByIngredients(ByIngredientsQuery.parse(req.query)));
});

router.get('/:id', optionalAuth, async (req, res) => {
  const { share } = GetRecipeQuery.parse(req.query);
  res.json({ recipe: await recipes.getRecipe(req.params.id as string, req.user, share) });
});

router.post('/', requireAuth, async (req, res) => {
  res.status(201).json({ recipe: await recipes.createRecipe(req.user!.id, CreateRecipeBody.parse(req.body)) });
});

router.patch('/:id', requireAuth, async (req, res) => {
  res.json({ recipe: await recipes.updateRecipe(req.params.id as string, req.user!, UpdateRecipeBody.parse(req.body)) });
});

router.delete('/:id', requireAuth, async (req, res) => {
  await recipes.deleteRecipe(req.params.id as string, req.user!);
  res.status(204).end();
});

router.post('/:id/images', requireAuth, imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Lipsește imaginea (câmpul „image”)');
  assertImageSignature(req.file.buffer, req.file.mimetype);
  res.status(201).json({ image: await recipes.addImage(req.params.id as string, req.user!, req.file) });
});

router.delete('/:id/images/:imageId', requireAuth, async (req, res) => {
  await recipes.removeImage(req.params.id as string, req.params.imageId as string, req.user!);
  res.status(204).end();
});

export default router;
