import { Router } from 'express';
import { z } from 'zod';
import { VmState } from '../config/system.config';
import { query } from '../db/pool';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  BillingEventRecord,
  BillingVmRecord,
  computeTenantBill,
  VmEventType,
} from '../services/billing';

const router = Router();

const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  department: z.string().trim().min(2).max(120).default('CSE'),
  contactEmail: z.string().email().optional(),
});

async function loadBillDataForTenants(tenantIds: string[]) {
  if (tenantIds.length === 0) return { vms: [], events: [] };

  const [vmsRes, eventsRes] = await Promise.all([
    query<{
      id: string;
      name: string;
      tenant_id: string;
      vcpu: number;
      ram_gb: number;
      os_image_id: string;
      state: VmState;
      host_id: string;
    }>(
      `SELECT id, name, tenant_id, vcpu, ram_gb, os_image_id, state, host_id
       FROM virtual_machines
       WHERE tenant_id = ANY($1::uuid[])
       ORDER BY created_at DESC`,
      [tenantIds]
    ),
    query<{
      id: string;
      vm_id: string;
      event_type: VmEventType;
      vcpu_snapshot: number;
      ram_gb_snapshot: number;
      occurred_at: Date;
    }>(
      `SELECT id::text, vm_id, event_type, vcpu_snapshot, ram_gb_snapshot, occurred_at
       FROM vm_events
       WHERE tenant_id = ANY($1::uuid[])
       ORDER BY occurred_at ASC, id ASC`,
      [tenantIds]
    ),
  ]);

  const vms: BillingVmRecord[] = vmsRes.rows.map((v) => ({
    id: v.id,
    name: v.name,
    tenantId: v.tenant_id,
    vcpu: v.vcpu,
    ramGb: v.ram_gb,
    osImageId: v.os_image_id,
    state: v.state,
    hostId: v.host_id,
  }));

  const events: BillingEventRecord[] = eventsRes.rows.map((e) => ({
    id: e.id,
    vmId: e.vm_id,
    eventType: e.event_type,
    vcpuSnapshot: e.vcpu_snapshot,
    ramGbSnapshot: e.ram_gb_snapshot,
    occurredAt: e.occurred_at,
  }));

  return { vms, events };
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const params: unknown[] = [];
    let where = '';

    if (user.role === 'tenant') {
      params.push(user.tenantId);
      where = `WHERE t.id = $1`;
    }

    const tenantsRes = await query<{
      id: string;
      name: string;
      slug: string;
      department: string;
      contact_email: string | null;
      created_at: Date;
    }>(
      `SELECT t.id, t.name, t.slug, t.department, t.contact_email, t.created_at
       FROM tenants t
       ${where}
       ORDER BY t.name ASC`,
      params
    );

    const tenantIds = tenantsRes.rows.map((t) => t.id);
    const { vms, events } = await loadBillDataForTenants(tenantIds);
    const now = new Date();

    const tenants = tenantsRes.rows.map((t) => {
      const tenantVms = vms.filter((v) => v.tenantId === t.id);
      const bill = computeTenantBill(t.id, vms, events, now);
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        department: t.department,
        contactEmail: t.contact_email,
        createdAt: new Date(t.created_at).toISOString(),
        runningVms: tenantVms.filter((v) => v.state === 'running').length,
        stoppedVms: tenantVms.filter((v) => v.state === 'stopped').length,
        terminatedVms: tenantVms.filter((v) => v.state === 'terminated').length,
        totalCpuAllocated: tenantVms
          .filter((v) => v.state === 'running')
          .reduce((sum, v) => sum + v.vcpu, 0),
        totalRamAllocatedGb: tenantVms
          .filter((v) => v.state === 'running')
          .reduce((sum, v) => sum + v.ramGb, 0),
        totalBillCost: bill.totalCost,
        totalRunningHours: bill.totalRunningHours,
      };
    });

    res.json({ tenants });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const body = createTenantSchema.parse(req.body);
    const slug = body.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);

    const inserted = await query<{
      id: string;
      name: string;
      slug: string;
      department: string;
      contact_email: string | null;
      created_at: Date;
    }>(
      `INSERT INTO tenants (name, slug, department, contact_email)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, slug, department, contact_email, created_at`,
      [body.name, slug, body.department, body.contactEmail || null]
    );

    const t = inserted.rows[0];
    res.status(201).json({
      tenant: {
        id: t.id,
        name: t.name,
        slug: t.slug,
        department: t.department,
        contactEmail: t.contact_email,
        createdAt: new Date(t.created_at).toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Mandatory API Endpoint: GET /api/tenants/:id/bill
 * Computes exact metered usage from vm_events Running periods.
 * Enforces tenant isolation strictly on the backend.
 */
router.get('/:id/bill', requireAuth, async (req, res, next) => {
  try {
    const tenantId = String(req.params.id);

    if (req.user!.role === 'tenant' && req.user!.tenantId !== tenantId) {
      throw new AppError(
        403,
        'Forbidden',
        'You can only view billing records for your own tenant.'
      );
    }

    const tenantRes = await query<{ id: string; name: string; department: string }>(
      `SELECT id, name, department FROM tenants WHERE id = $1`,
      [tenantId]
    );
    if (tenantRes.rows.length === 0) {
      throw new AppError(404, 'Tenant not found');
    }

    const { vms, events } = await loadBillDataForTenants([tenantId]);
    const bill = computeTenantBill(tenantId, vms, events, new Date());

    res.json({
      tenant: tenantRes.rows[0],
      bill,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
