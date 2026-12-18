import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { businessAnalytics } from '../services/analytics.service.js';

const router = Router();

const isValidTz = (tz: string) => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

router.get(
  '/',
  requireAuth,
  requireRole('owner'),
  validate({
    query: z.object({
      days: z.coerce.number().int().min(1).max(90).default(14),
      tz: z.string().max(60).refine(isValidTz, 'Unknown time zone').default('UTC'),
    }),
  }),
  async (req, res) => {
    const { days, tz } = res.locals.query;
    res.json(await businessAnalytics(req.auth!.business, days, tz));
  },
);

export default router;
