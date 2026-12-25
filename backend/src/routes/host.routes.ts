import { Router } from 'express';
import { z } from 'zod';
import { HOST_STATES } from '../config/system.config';
import { withTransaction } from '../db/pool';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  getActivePlacementPolicy,
  loadHostsWithUsage,
  recordUtilizationSnapshots,
} from '../services/vmService';

const router = Router();

const patchHostSchema = z.object({
  status: z.enum(HOST_STATES),
});

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const [hosts, activePolicy] = await Promise.all([
      loadHostsWithUsage(),
      getActivePlacementPolicy(),
    ]);

    const summary = {
      totalHosts: hosts.length,
      activeHosts: hosts.filter((h) => h.status === 'active').length,
      poweredOffHosts: hosts.filter((h) => h.status === 'powered_off').length,
      totalPhysicalCpu: hosts.reduce((sum, h) => sum + h.physicalCpu, 0),
      totalVirtualCpu: hosts.reduce((sum, h) => sum + h.virtualCpuCapacity, 0),
      totalAllocatedCpu: hosts.reduce((sum, h) => sum + h.allocatedCpu, 0),
      totalFreeCpu: hosts.reduce(
        (sum, h) => sum + (h.status === 'active' ? h.freeCpu : 0),
        0
      ),
      totalRamGb: hosts.reduce((sum, h) => sum + h.virtualRamCapacityGb, 0),
      totalAllocatedRamGb: hosts.reduce((sum, h) => sum + h.allocatedRamGb, 0),
      totalFreeRamGb: hosts.reduce(
        (sum, h) => sum + (h.status === 'active' ? h.freeRamGb : 0),
        0
      ),
      totalRunningVms: hosts.reduce((sum, h) => sum + h.runningVmCount, 0),
      activePlacementPolicy: activePolicy,
    };

    res.json({ hosts, summary });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const hostId = String(req.params.id);
    const body = patchHostSchema.parse(req.body);

    const updated = await withTransaction(async (client) => {
      const hosts = await loadHostsWithUsage(client, true);
      const host = hosts.find((h) => h.id === hostId);
      if (!host) {
        throw new AppError(404, `Host '${hostId}' not found`);
      }

      if (body.status === 'powered_off' && host.runningVmCount > 0) {
        throw new AppError(
          409,
          `Cannot power off ${host.hostname}: it still hosts ${host.runningVmCount} running VM(s). Migrate or stop them first.`
        );
      }

      await client.query(
        `UPDATE hosts SET status = $1, updated_at = NOW() WHERE id = $2`,
        [body.status, hostId]
      );
      await recordUtilizationSnapshots(client);

      const refreshed = await loadHostsWithUsage(client, false);
      return refreshed.find((h) => h.id === hostId)!;
    });

    res.json({ host: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
