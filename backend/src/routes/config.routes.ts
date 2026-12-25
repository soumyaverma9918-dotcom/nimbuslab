import { Router } from 'express';
import { z } from 'zod';
import {
  getPublicSystemConfig,
  PLACEMENT_POLICIES,
  PlacementPolicy,
} from '../config/system.config';
import { query } from '../db/pool';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { getActivePlacementPolicy } from '../services/vmService';

const router = Router();

const updateConfigSchema = z.object({
  placementPolicy: z.enum(PLACEMENT_POLICIES),
});

router.get('/', async (_req, res, next) => {
  try {
    let activePolicy: PlacementPolicy = 'best-fit';
    try {
      activePolicy = await getActivePlacementPolicy();
    } catch {
      // Allow reading public static config before DB is seeded/connected
    }
    res.json(getPublicSystemConfig(activePolicy));
  } catch (err) {
    next(err);
  }
});

router.patch('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const body = updateConfigSchema.parse(req.body);
    await query(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES ('placement_policy', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [body.placementPolicy]
    );
    res.json(getPublicSystemConfig(body.placementPolicy));
  } catch (err) {
    next(err);
  }
});

export default router;
