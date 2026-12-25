import { Router } from 'express';
import { query } from '../db/pool';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 250);
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (user.role === 'tenant') {
      params.push(user.tenantId);
      conditions.push(`e.tenant_id = $${params.length}`);
    } else if (typeof req.query.tenantId === 'string' && req.query.tenantId) {
      params.push(req.query.tenantId);
      conditions.push(`e.tenant_id = $${params.length}`);
    }

    if (typeof req.query.eventType === 'string' && req.query.eventType) {
      params.push(req.query.eventType);
      conditions.push(`e.event_type = $${params.length}`);
    }

    params.push(limit);
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query<{
      id: string;
      vm_id: string;
      vm_name: string;
      tenant_id: string;
      tenant_name: string;
      event_type: string;
      host_id: string | null;
      from_host_id: string | null;
      to_host_id: string | null;
      vcpu_snapshot: number;
      ram_gb_snapshot: number;
      actor_name: string | null;
      reason: string | null;
      occurred_at: Date;
    }>(
      `SELECT
         e.id::text, e.vm_id, vm.name AS vm_name,
         e.tenant_id, t.name AS tenant_name,
         e.event_type, e.host_id, e.from_host_id, e.to_host_id,
         e.vcpu_snapshot, e.ram_gb_snapshot,
         u.full_name AS actor_name,
         e.reason, e.occurred_at
       FROM vm_events e
       JOIN virtual_machines vm ON vm.id = e.vm_id
       JOIN tenants t ON t.id = e.tenant_id
       LEFT JOIN users u ON u.id = e.actor_user_id
       ${whereClause}
       ORDER BY e.occurred_at DESC, e.id DESC
       LIMIT $${params.length}`,
      params
    );

    res.json({
      events: result.rows.map((r) => ({
        id: r.id,
        vmId: r.vm_id,
        vmName: r.vm_name,
        tenantId: r.tenant_id,
        tenantName: r.tenant_name,
        eventType: r.event_type,
        hostId: r.host_id,
        fromHostId: r.from_host_id,
        toHostId: r.to_host_id,
        vcpuSnapshot: r.vcpu_snapshot,
        ramGbSnapshot: r.ram_gb_snapshot,
        actorName: r.actor_name,
        reason: r.reason,
        occurredAt: new Date(r.occurred_at).toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/migrations', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const params: unknown[] = [];
    let whereClause = '';
    if (user.role === 'tenant') {
      params.push(user.tenantId);
      whereClause = `WHERE vm.tenant_id = $1`;
    }

    const result = await query<{
      id: string;
      vm_id: string;
      vm_name: string;
      tenant_name: string;
      from_host_id: string;
      to_host_id: string;
      initiated_by_name: string | null;
      reason: string | null;
      migrated_at: Date;
    }>(
      `SELECT
         m.id, m.vm_id, vm.name AS vm_name, t.name AS tenant_name,
         m.from_host_id, m.to_host_id,
         u.full_name AS initiated_by_name,
         m.reason, m.migrated_at
       FROM migrations m
       JOIN virtual_machines vm ON vm.id = m.vm_id
       JOIN tenants t ON t.id = vm.tenant_id
       LEFT JOIN users u ON u.id = m.initiated_by
       ${whereClause}
       ORDER BY m.migrated_at DESC
       LIMIT 100`,
      params
    );

    res.json({
      migrations: result.rows.map((r) => ({
        id: r.id,
        vmId: r.vm_id,
        vmName: r.vm_name,
        tenantName: r.tenant_name,
        fromHostId: r.from_host_id,
        toHostId: r.to_host_id,
        initiatedByName: r.initiated_by_name,
        reason: r.reason,
        migratedAt: new Date(r.migrated_at).toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
