import { Router } from 'express';
import { z } from 'zod';
import { SYSTEM_CONFIG } from '../config/system.config';
import { query } from '../db/pool';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  applyConsolidation,
  evaluateAutoscaleGroup,
  getUtilizationHeatmap,
  listAutoscaleGroups,
  previewConsolidation,
} from '../services/bonusService';

const router = Router();

const createAsgSchema = z.object({
  name: z.string().trim().min(2).max(80),
  tenantId: z.string().uuid().optional(),
  cpuThresholdPercent: z.coerce.number().int().min(10).max(100),
  templateVcpu: z.coerce.number().int().min(1).max(SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST),
  templateRamGb: z.coerce.number().int().min(1).max(SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB),
  templateOsImageId: z.string().min(1),
});

const evaluateAsgSchema = z.object({
  observedAvgCpuPercent: z.coerce.number().min(0).max(100).optional(),
});

// Bonus 1: Host consolidation
router.get('/consolidation/preview', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const plan = await previewConsolidation();
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

router.post('/consolidation/apply', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const result = await applyConsolidation(req.user!);
    res.json({ result });
  } catch (err) {
    next(err);
  }
});

// Bonus 2: Host utilization heatmap over time
router.get('/heatmap', requireAuth, async (req, res, next) => {
  try {
    const limit = Number(req.query.limit || 16);
    const heatmap = await getUtilizationHeatmap(limit);
    res.json({ heatmap });
  } catch (err) {
    next(err);
  }
});

// Bonus 3: Auto-scaling groups
router.get('/autoscale-groups', requireAuth, async (req, res, next) => {
  try {
    const groups = await listAutoscaleGroups(req.user!);
    res.json({ groups });
  } catch (err) {
    next(err);
  }
});

router.post('/autoscale-groups', requireAuth, async (req, res, next) => {
  try {
    const body = createAsgSchema.parse(req.body);
    const tenantId =
      req.user!.role === 'tenant' ? req.user!.tenantId : body.tenantId;
    if (!tenantId) {
      throw new AppError(400, 'tenantId is required');
    }

    const validImage = SYSTEM_CONFIG.OS_IMAGES.some(
      (i) => i.id === body.templateOsImageId
    );
    if (!validImage) {
      throw new AppError(400, 'Invalid template OS image');
    }

    const inserted = await query(
      `INSERT INTO autoscale_groups (
         name, tenant_id, cpu_threshold_percent,
         template_vcpu, template_ram_gb, template_os_image_id, enabled
       ) VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id, name, tenant_id, cpu_threshold_percent, template_vcpu, template_ram_gb, template_os_image_id, enabled, created_at`,
      [
        body.name,
        tenantId,
        body.cpuThresholdPercent,
        body.templateVcpu,
        body.templateRamGb,
        body.templateOsImageId,
      ]
    );

    res.status(201).json({ group: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.post('/autoscale-groups/:id/evaluate', requireAuth, async (req, res, next) => {
  try {
    const body = evaluateAsgSchema.parse(req.body || {});
    const outcome = await evaluateAutoscaleGroup(
      req.user!,
      String(req.params.id),
      body.observedAvgCpuPercent
    );
    res.json(outcome);
  } catch (err) {
    next(err);
  }
});

export default router;
