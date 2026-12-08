import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { slugify } from '../../lib/slug.js';

// Citirea taxonomiei este publică. Administrarea ei (A2) vine în Sprint 4, sub /admin.
const router = Router();

router.get('/categories', async (_req, res) => {
  res.json({ items: await prisma.category.findMany({ orderBy: { name: 'asc' } }) });
});

router.get('/techniques', async (_req, res) => {
  res.json({ items: await prisma.technique.findMany({ orderBy: { name: 'asc' } }) });
});

const IngredientQuery = z.object({
  q: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(20),
});

/** Autocomplete pentru ingrediente; caută și fără diacritice („branza” găsește „brânză”). */
router.get('/ingredients', async (req, res) => {
  const { q, limit } = IngredientQuery.parse(req.query);
  const items = await prisma.ingredient.findMany({
    where: q
      ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { slug: { contains: slugify(q) } }] }
      : undefined,
    orderBy: { name: 'asc' },
    take: limit,
    select: { id: true, name: true, slug: true, isStaple: true },
  });
  res.json({ items });
});

export default router;
