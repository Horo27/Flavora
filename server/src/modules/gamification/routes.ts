import { Router } from 'express';
import { LIMITS, POINTS, RANKS, TECHNIQUE_BADGE_THRESHOLDS } from './rules.js';

const router = Router();

/** Regulile de punctare, publice: pagina „Cum funcționează punctele” (Q3) și tabul Progres le citesc de aici. */
router.get('/rules', (_req, res) => {
  res.json({ points: POINTS, limits: LIMITS, ranks: RANKS, techniqueBadgeThresholds: TECHNIQUE_BADGE_THRESHOLDS });
});

export default router;
