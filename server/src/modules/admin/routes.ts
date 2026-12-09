import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as catalog from './catalog.js';
import {
  CatalogId, CategoryBody, IngredientBody, IngredientPatch, RoleBody, SearchQuery, SuspensionBody, TechniqueBody, TechniquePatch,
} from './schemas.js';
import * as admin from './users.js';

/** Montat la /api/v1/admin. Doar administratorii (A1, A2, Q8). */
const router = Router();
router.use(requireAuth, requireRole('ADMIN'));

const id = (raw: unknown) => {
  const parsed = CatalogId.safeParse(raw);
  return parsed.success ? parsed.data : -1; // un id invalid nu există: 404
};

// ───────────── Conturi (A1) ─────────────

router.get('/users', async (req, res) => {
  res.json(await admin.listUsers(SearchQuery.parse(req.query)));
});

router.patch('/users/:id/role', async (req, res) => {
  res.json({ user: await admin.setRole(req.user!.id, req.params.id as string, RoleBody.parse(req.body ?? {})) });
});

router.post('/users/:id/suspension', async (req, res) => {
  res.json({ user: await admin.suspendUser(req.user!.id, req.params.id as string, SuspensionBody.parse(req.body ?? {})) });
});

router.delete('/users/:id/suspension', async (req, res) => {
  res.json({ user: await admin.liftSuspension(req.user!.id, req.params.id as string) });
});

// ───────────── Jurnal (Q8) ─────────────

router.get('/audit', async (req, res) => {
  res.json(await admin.listAudit(SearchQuery.parse(req.query)));
});

// ───────────── Catalog (A2) ─────────────

router.get('/categories', async (_req, res) => {
  res.json({ items: await catalog.listCategories() });
});
router.post('/categories', async (req, res) => {
  res.status(201).json({ item: await catalog.createCategory(req.user!.id, CategoryBody.parse(req.body ?? {})) });
});
router.patch('/categories/:id', async (req, res) => {
  res.json({ item: await catalog.updateCategory(req.user!.id, id(req.params.id), CategoryBody.partial().parse(req.body ?? {})) });
});
router.delete('/categories/:id', async (req, res) => {
  await catalog.deleteCategory(req.user!.id, id(req.params.id));
  res.status(204).end();
});

router.get('/techniques', async (_req, res) => {
  res.json({ items: await catalog.listTechniques() });
});
router.post('/techniques', async (req, res) => {
  res.status(201).json({ item: await catalog.createTechnique(req.user!.id, TechniqueBody.parse(req.body ?? {})) });
});
router.patch('/techniques/:id', async (req, res) => {
  res.json({ item: await catalog.updateTechnique(req.user!.id, id(req.params.id), TechniquePatch.parse(req.body ?? {})) });
});
router.delete('/techniques/:id', async (req, res) => {
  await catalog.deleteTechnique(req.user!.id, id(req.params.id));
  res.status(204).end();
});

router.get('/ingredients', async (req, res) => {
  res.json(await catalog.listIngredients(SearchQuery.parse(req.query)));
});
router.post('/ingredients', async (req, res) => {
  res.status(201).json({ item: await catalog.createIngredient(req.user!.id, IngredientBody.parse(req.body ?? {})) });
});
router.patch('/ingredients/:id', async (req, res) => {
  res.json({ item: await catalog.updateIngredient(req.user!.id, id(req.params.id), IngredientPatch.parse(req.body ?? {})) });
});
router.delete('/ingredients/:id', async (req, res) => {
  await catalog.deleteIngredient(req.user!.id, id(req.params.id));
  res.status(204).end();
});

export default router;
