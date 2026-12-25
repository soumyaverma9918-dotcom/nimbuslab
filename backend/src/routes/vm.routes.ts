import { Router } from 'express';
import { z } from 'zod';
import { SYSTEM_CONFIG, VM_STATES } from '../config/system.config';
import { query } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  createVmAtomic,
  getVmById,
  performVmActionAtomic,
} from '../services/vmService';

const router = Router();

const createVmSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'VM name must be at least 2 characters')
    .max(64, 'VM name cannot exceed 64 characters'),
  tenantId: z.string().uuid().optional(),
  vcpu: z.coerce.number().int().min(1).max(SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST),
  ramGb: z.coerce.number().int().min(1).max(SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB),
  osImageId: z.string().min(1),
});

const patchVmSchema = z.object({
  action: z.enum(['start', 'stop', 'terminate', 'migrate']),
  targetHostId: z.string().min(1).optional(),
  reason: z.string().max(240).optional(),
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const conditions: string[] = [];
    const params: unknown[] = [];

    // Enforce backend multi-tenant isolation
    if (user.role === 'tenant') {
      params.push(user.tenantId);
      conditions.push(`vm.tenant_id = $${params.length}`);
    } else if (typeof req.query.tenantId === 'string' && req.query.tenantId) {
      params.push(req.query.tenantId);
      conditions.push(`vm.tenant_id = $${params.length}`);
    }

    if (typeof req.query.hostId === 'string' && req.query.hostId) {
      params.push(req.query.hostId);
      conditions.push(`vm.host_id = $${params.length}`);
    }

    if (
      typeof req.query.state === 'string' &&
      (VM_STATES as readonly string[]).includes(req.query.state)
    ) {
      params.push(req.query.state);
      conditions.push(`vm.state = $${params.length}`);
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      params.push(`%${req.query.search.trim().toLowerCase()}%`);
      conditions.push(
        `(LOWER(vm.name) LIKE $${params.length} OR LOWER(t.name) LIKE $${params.length} OR LOWER(h.hostname) LIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query<{
      id: string;
      name: string;
      tenant_id: string;
      tenant_name: string;
      host_id: string;
      hostname: string;
      vcpu: number;
      ram_gb: number;
      os_image_id: string;
      state: string;
      placement_policy_used: string;
      created_by: string | null;
      created_at: Date;
      updated_at: Date;
      terminated_at: Date | null;
    }>(
      `SELECT
         vm.id, vm.name, vm.tenant_id, t.name AS tenant_name,
         vm.host_id, h.hostname, vm.vcpu, vm.ram_gb, vm.os_image_id,
         vm.state, vm.placement_policy_used, vm.created_by,
         vm.created_at, vm.updated_at, vm.terminated_at
       FROM virtual_machines vm
       JOIN tenants t ON t.id = vm.tenant_id
       JOIN hosts h ON h.id = vm.host_id
       ${whereClause}
       ORDER BY vm.created_at DESC`,
      params
    );

    const vms = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      tenantId: row.tenant_id,
      tenantName: row.tenant_name,
      hostId: row.host_id,
      hostname: row.hostname,
      vcpu: row.vcpu,
      ramGb: row.ram_gb,
      osImageId: row.os_image_id,
      osImageName:
        SYSTEM_CONFIG.OS_IMAGES.find((img) => img.id === row.os_image_id)?.name ||
        row.os_image_id,
      state: row.state,
      placementPolicyUsed: row.placement_policy_used,
      createdBy: row.created_by,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      terminatedAt: row.terminated_at ? new Date(row.terminated_at).toISOString() : null,
    }));

    res.json({ vms });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const vm = await getVmById(String(req.params.id));
    if (!vm) throw new AppError(404, 'Virtual machine not found');

    if (req.user!.role === 'tenant' && vm.tenantId !== req.user!.tenantId) {
      throw new AppError(
        403,
        'Forbidden',
        'You cannot access virtual machines belonging to another tenant.'
      );
    }

    res.json({ vm });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = createVmSchema.parse(req.body);
    const { vm, placementDecision } = await createVmAtomic(req.user!, body);

    res.status(201).json({
      vm,
      placement: {
        policyUsed: placementDecision.policyUsed,
        selectedHostId: vm.hostId,
        selectedHostname: vm.hostname,
        evaluatedHosts: placementDecision.evaluatedHosts,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const body = patchVmSchema.parse(req.body);
    const vm = await performVmActionAtomic(req.user!, String(req.params.id), body);
    res.json({ vm, action: body.action });
  } catch (err) {
    next(err);
  }
});

export default router;
