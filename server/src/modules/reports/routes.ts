import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { ReportBody } from './schemas.js';
import * as reports from './service.js';

/** Montat la /api/v1/reports. */
const router = Router();

router.post('/', requireAuth, async (req, res) => {
  res.status(201).json({ report: await reports.createReport(req.user!, ReportBody.parse(req.body ?? {})) });
});

export default router;
