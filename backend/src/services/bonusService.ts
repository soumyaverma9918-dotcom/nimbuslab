import { SYSTEM_CONFIG } from '../config/system.config';
import { query, withTransaction } from '../db/pool';
import { AuthUser } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { buildConsolidationPlan, ConsolidationPlan } from './scheduler';
import {
  createVmAtomic,
  loadHostsWithUsage,
  recordUtilizationSnapshots,
} from './vmService';

export async function previewConsolidation(): Promise<ConsolidationPlan> {
  const hosts = await loadHostsWithUsage();
  const vmsRes = await query<{
    id: string;
    name: string;
    host_id: string;
    vcpu: number;
    ram_gb: number;
  }>(
    `SELECT id, name, host_id, vcpu, ram_gb
     FROM virtual_machines
     WHERE state = 'running'
     ORDER BY ram_gb DESC, vcpu DESC, id ASC`
  );

  return buildConsolidationPlan(
    hosts,
    vmsRes.rows.map((v) => ({
      id: v.id,
      name: v.name,
      hostId: v.host_id,
      vcpu: v.vcpu,
      ramGb: v.ram_gb,
    }))
  );
}

export async function applyConsolidation(actor: AuthUser) {
  return withTransaction(async (client) => {
    const hosts = await loadHostsWithUsage(client, true);
    const vmsRes = await client.query<{
      id: string;
      name: string;
      tenant_id: string;
      host_id: string;
      vcpu: number;
      ram_gb: number;
    }>(
      `SELECT id, name, tenant_id, host_id, vcpu, ram_gb
       FROM virtual_machines
       WHERE state = 'running'
       ORDER BY ram_gb DESC, vcpu DESC, id ASC`
    );

    const plan = buildConsolidationPlan(
      hosts,
      vmsRes.rows.map((v) => ({
        id: v.id,
        name: v.name,
        hostId: v.host_id,
        vcpu: v.vcpu,
        ramGb: v.ram_gb,
      }))
    );

    const vmMap = new Map(vmsRes.rows.map((v) => [v.id, v]));

    // Execute every planned migration atomically
    for (const move of plan.moves) {
      const vm = vmMap.get(move.vmId);
      if (!vm) continue;

      await client.query(
        `UPDATE virtual_machines SET host_id = $1, updated_at = NOW() WHERE id = $2`,
        [move.toHostId, move.vmId]
      );
      await client.query(
        `INSERT INTO migrations (vm_id, from_host_id, to_host_id, initiated_by, reason)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          move.vmId,
          move.fromHostId,
          move.toHostId,
          actor.id,
          'Automated host consolidation (energy optimization)',
        ]
      );
      await client.query(
        `INSERT INTO vm_events (
           vm_id, tenant_id, event_type, host_id, from_host_id, to_host_id,
           vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
         ) VALUES ($1, $2, 'migrated', $3, $4, $3, $5, $6, $7, $8)`,
        [
          move.vmId,
          vm.tenant_id,
          move.toHostId,
          move.fromHostId,
          move.vcpu,
          move.ramGb,
          actor.id,
          `Consolidated from ${move.fromHostId} to ${move.toHostId}`,
        ]
      );
    }

    // Ensure target active hosts are powered on
    if (plan.activeHostIds.length > 0) {
      await client.query(
        `UPDATE hosts SET status = 'active', updated_at = NOW() WHERE id = ANY($1::text[])`,
        [plan.activeHostIds]
      );
    }

    // Power off empty hosts that have zero running VMs
    if (plan.emptyHostIdsToPowerOff.length > 0) {
      await client.query(
        `UPDATE hosts SET status = 'powered_off', updated_at = NOW() WHERE id = ANY($1::text[])`,
        [plan.emptyHostIdsToPowerOff]
      );
    }

    await recordUtilizationSnapshots(client);

    return {
      ...plan,
      migrationsExecuted: plan.moves.length,
      hostsPoweredOff: plan.emptyHostIdsToPowerOff.length,
      estimatedKwhSavedPerDay:
        Math.round(((plan.estimatedWattsSaved * 24) / 1000) * 100) / 100,
    };
  });
}

export async function getUtilizationHeatmap(limitPerHost = 16) {
  const safeLimit = Math.min(Math.max(limitPerHost, 6), 48);
  const res = await query<{
    host_id: string;
    cpu_used: number;
    cpu_capacity: number;
    ram_used_gb: number;
    ram_capacity_gb: number;
    running_vms: number;
    recorded_at: Date;
  }>(
    `SELECT host_id, cpu_used, cpu_capacity, ram_used_gb, ram_capacity_gb, running_vms, recorded_at
     FROM (
       SELECT
         host_id, cpu_used, cpu_capacity, ram_used_gb, ram_capacity_gb, running_vms, recorded_at,
         ROW_NUMBER() OVER (PARTITION BY host_id ORDER BY recorded_at DESC) AS rn
       FROM utilization_snapshots
     ) ranked
     WHERE rn <= $1
     ORDER BY host_id ASC, recorded_at ASC`,
    [safeLimit]
  );

  const grouped: Record<
    string,
    Array<{
      recordedAt: string;
      cpuPercent: number;
      ramPercent: number;
      combinedPercent: number;
      runningVms: number;
    }>
  > = {};

  for (const row of res.rows) {
    if (!grouped[row.host_id]) grouped[row.host_id] = [];
    const cpuPercent =
      row.cpu_capacity > 0
        ? Math.round((row.cpu_used / row.cpu_capacity) * 1000) / 10
        : 0;
    const ramPercent =
      row.ram_capacity_gb > 0
        ? Math.round((row.ram_used_gb / row.ram_capacity_gb) * 1000) / 10
        : 0;
    grouped[row.host_id].push({
      recordedAt: new Date(row.recorded_at).toISOString(),
      cpuPercent,
      ramPercent,
      combinedPercent: Math.round(((cpuPercent + ramPercent) / 2) * 10) / 10,
      runningVms: row.running_vms,
    });
  }

  return grouped;
}

export async function listAutoscaleGroups(actor: AuthUser) {
  const params: unknown[] = [];
  let where = '';
  if (actor.role === 'tenant' && actor.tenantId) {
    params.push(actor.tenantId);
    where = `WHERE ag.tenant_id = $1`;
  }

  const res = await query<{
    id: string;
    name: string;
    tenant_id: string;
    tenant_name: string;
    cpu_threshold_percent: number;
    template_vcpu: number;
    template_ram_gb: number;
    template_os_image_id: string;
    enabled: boolean;
    last_scaled_at: Date | null;
    created_at: Date;
    member_count: string;
  }>(
    `SELECT
       ag.*,
       t.name AS tenant_name,
       COUNT(agm.vm_id)::text AS member_count
     FROM autoscale_groups ag
     JOIN tenants t ON t.id = ag.tenant_id
     LEFT JOIN autoscale_group_members agm ON agm.group_id = ag.id
     ${where}
     GROUP BY ag.id, t.name
     ORDER BY ag.created_at DESC`,
    params
  );

  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    tenantId: r.tenant_id,
    tenantName: r.tenant_name,
    cpuThresholdPercent: r.cpu_threshold_percent,
    templateVcpu: r.template_vcpu,
    templateRamGb: r.template_ram_gb,
    templateOsImageId: r.template_os_image_id,
    enabled: r.enabled,
    memberCount: Number(r.member_count),
    lastScaledAt: r.last_scaled_at ? new Date(r.last_scaled_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

/**
 * Evaluates an auto-scaling group against the simulated/live average CPU utilization.
 * If averageCpuPercent > group.cpu_threshold_percent, launches a new VM from the template.
 */
export async function evaluateAutoscaleGroup(
  actor: AuthUser,
  groupId: string,
  observedAvgCpuPercent?: number
) {
  return withTransaction(async (client) => {
    const groupRes = await client.query<{
      id: string;
      name: string;
      tenant_id: string;
      cpu_threshold_percent: number;
      template_vcpu: number;
      template_ram_gb: number;
      template_os_image_id: string;
      enabled: boolean;
    }>(`SELECT * FROM autoscale_groups WHERE id = $1 FOR UPDATE`, [groupId]);

    if (groupRes.rows.length === 0) {
      throw new AppError(404, 'Auto-scaling group not found');
    }
    const group = groupRes.rows[0];

    if (actor.role === 'tenant' && actor.tenantId !== group.tenant_id) {
      throw new AppError(403, 'Forbidden');
    }
    if (!group.enabled) {
      return { scaled: false, reason: 'Auto-scaling group is disabled.' };
    }

    const memberCountRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM autoscale_group_members agm
       JOIN virtual_machines vm ON vm.id = agm.vm_id
       WHERE agm.group_id = $1 AND vm.state = 'running'`,
      [group.id]
    );
    const currentMembers = Number(memberCountRes.rows[0].count);

    // Derive cluster average CPU utilization if caller didn't supply a spike metric
    let avgCpu = observedAvgCpuPercent;
    if (avgCpu === undefined) {
      const hosts = await loadHostsWithUsage(client, false);
      const activeHosts = hosts.filter((h) => h.status === 'active');
      avgCpu =
        activeHosts.length > 0
          ? Math.round(
              (activeHosts.reduce((sum, h) => sum + h.cpuUtilizationPercent, 0) /
                activeHosts.length) *
                10
            ) / 10
          : 0;
    }

    if (avgCpu <= group.cpu_threshold_percent) {
      return {
        scaled: false,
        observedAvgCpuPercent: avgCpu,
        thresholdPercent: group.cpu_threshold_percent,
        currentMembers,
        reason: `Average CPU (${avgCpu}%) is within threshold (${group.cpu_threshold_percent}%).`,
      };
    }

    if (currentMembers >= SYSTEM_CONFIG.MAX_VMS_PER_AUTOSCALE_GROUP) {
      return {
        scaled: false,
        observedAvgCpuPercent: avgCpu,
        thresholdPercent: group.cpu_threshold_percent,
        currentMembers,
        reason: `Group already at max capacity (${SYSTEM_CONFIG.MAX_VMS_PER_AUTOSCALE_GROUP} VMs).`,
      };
    }

    const newVmName = `${group.name}-node-${currentMembers + 1}`;
    const { vm } = await createVmAtomic(
      actor,
      {
        name: newVmName,
        tenantId: group.tenant_id,
        vcpu: group.template_vcpu,
        ramGb: group.template_ram_gb,
        osImageId: group.template_os_image_id,
        isAutoscaled: true,
        reason: `Auto-scaled because avg CPU (${avgCpu}%) exceeded threshold (${group.cpu_threshold_percent}%).`,
      },
      client
    );

    await client.query(
      `INSERT INTO autoscale_group_members (group_id, vm_id) VALUES ($1, $2)`,
      [group.id, vm.id]
    );
    await client.query(
      `UPDATE autoscale_groups SET last_scaled_at = NOW() WHERE id = $1`,
      [group.id]
    );

    return {
      scaled: true,
      observedAvgCpuPercent: avgCpu,
      thresholdPercent: group.cpu_threshold_percent,
      vm,
    };
  });
}
