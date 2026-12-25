import { PoolClient } from 'pg';
import {
  HostState,
  PlacementPolicy,
  SYSTEM_CONFIG,
  VmState,
} from '../config/system.config';
import { query, withTransaction } from '../db/pool';
import { AppError } from '../middleware/errorHandler';
import { AuthUser } from '../middleware/auth';
import {
  canHostFit,
  HostCapacitySnapshot,
  selectHost,
} from './scheduler';

export interface HostWithUsage extends HostCapacitySnapshot {
  rack: string;
  zone: string;
  freeCpu: number;
  freeRamGb: number;
  stoppedVmCount: number;
  totalVmCount: number;
  cpuUtilizationPercent: number;
  ramUtilizationPercent: number;
  utilizationPercent: number;
  updatedAt: string;
}

export interface VmRecord {
  id: string;
  name: string;
  tenantId: string;
  tenantName: string;
  hostId: string;
  hostname: string;
  vcpu: number;
  ramGb: number;
  osImageId: string;
  osImageName: string;
  state: VmState;
  placementPolicyUsed: PlacementPolicy;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  terminatedAt: string | null;
}

function getOsImageName(imageId: string): string {
  return (
    SYSTEM_CONFIG.OS_IMAGES.find((img) => img.id === imageId)?.name || imageId
  );
}

/**
 * Fetches the currently active placement policy from PostgreSQL.
 */
export async function getActivePlacementPolicy(
  client?: PoolClient
): Promise<PlacementPolicy> {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec<{ value: string }>(
    `SELECT value FROM system_settings WHERE key = 'placement_policy'`
  );
  const val = res.rows[0]?.value;
  if (val === 'first-fit' || val === 'best-fit') {
    return val;
  }
  return SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY;
}

/**
 * Reads all hosts with live derived CPU/RAM usage.
 * When called inside a transaction with `lockHosts = true`, acquires FOR UPDATE
 * row locks on `hosts` ordered by id so concurrent allocations serialize cleanly.
 */
export async function loadHostsWithUsage(
  client?: PoolClient,
  lockHosts = false
): Promise<HostWithUsage[]> {
  const exec = client ? client.query.bind(client) : query;

  if (lockHosts && client) {
    await client.query(`SELECT id FROM hosts ORDER BY id ASC FOR UPDATE`);
  }

  const res = await exec<{
    id: string;
    hostname: string;
    rack: string;
    zone: string;
    physical_cpu: number;
    physical_ram_gb: number;
    virtual_cpu_capacity: number;
    virtual_ram_capacity_gb: number;
    status: HostState;
    updated_at: Date;
    allocated_cpu: string;
    allocated_ram_gb: string;
    running_vm_count: string;
    stopped_vm_count: string;
  }>(
    `SELECT
       h.id,
       h.hostname,
       h.rack,
       h.zone,
       h.physical_cpu,
       h.physical_ram_gb,
       h.virtual_cpu_capacity,
       h.virtual_ram_capacity_gb,
       h.status,
       h.updated_at,
       COALESCE(SUM(CASE WHEN vm.state = 'running' THEN vm.vcpu ELSE 0 END), 0)::text AS allocated_cpu,
       COALESCE(SUM(CASE WHEN vm.state = 'running' THEN vm.ram_gb ELSE 0 END), 0)::text AS allocated_ram_gb,
       COALESCE(COUNT(CASE WHEN vm.state = 'running' THEN 1 END), 0)::text AS running_vm_count,
       COALESCE(COUNT(CASE WHEN vm.state = 'stopped' THEN 1 END), 0)::text AS stopped_vm_count
     FROM hosts h
     LEFT JOIN virtual_machines vm ON vm.host_id = h.id AND vm.state IN ('running', 'stopped')
     GROUP BY h.id
     ORDER BY h.id ASC`
  );

  return res.rows.map((row) => {
    const allocatedCpu = Number(row.allocated_cpu);
    const allocatedRamGb = Number(row.allocated_ram_gb);
    const runningVmCount = Number(row.running_vm_count);
    const stoppedVmCount = Number(row.stopped_vm_count);
    const freeCpu = row.virtual_cpu_capacity - allocatedCpu;
    const freeRamGb = row.virtual_ram_capacity_gb - allocatedRamGb;
    const cpuUtil =
      row.virtual_cpu_capacity > 0
        ? Math.round((allocatedCpu / row.virtual_cpu_capacity) * 1000) / 10
        : 0;
    const ramUtil =
      row.virtual_ram_capacity_gb > 0
        ? Math.round((allocatedRamGb / row.virtual_ram_capacity_gb) * 1000) / 10
        : 0;
    const overallUtil = Math.round(((cpuUtil + ramUtil) / 2) * 10) / 10;

    return {
      id: row.id,
      hostname: row.hostname,
      rack: row.rack,
      zone: row.zone,
      status: row.status,
      physicalCpu: row.physical_cpu,
      physicalRamGb: row.physical_ram_gb,
      virtualCpuCapacity: row.virtual_cpu_capacity,
      virtualRamCapacityGb: row.virtual_ram_capacity_gb,
      allocatedCpu,
      allocatedRamGb,
      freeCpu,
      freeRamGb,
      runningVmCount,
      stoppedVmCount,
      totalVmCount: runningVmCount + stoppedVmCount,
      cpuUtilizationPercent: cpuUtil,
      ramUtilizationPercent: ramUtil,
      utilizationPercent: overallUtil,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  });
}

/**
 * Records a point-in-time snapshot of all hosts for the utilization heatmap.
 */
export async function recordUtilizationSnapshots(client: PoolClient): Promise<void> {
  const hosts = await loadHostsWithUsage(client, false);
  for (const h of hosts) {
    await client.query(
      `INSERT INTO utilization_snapshots (
         host_id, cpu_used, cpu_capacity, ram_used_gb, ram_capacity_gb, running_vms
       ) VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        h.id,
        h.allocatedCpu,
        h.virtualCpuCapacity,
        h.allocatedRamGb,
        h.virtualRamCapacityGb,
        h.runningVmCount,
      ]
    );
  }
}

export async function getVmById(
  vmId: string,
  client?: PoolClient
): Promise<VmRecord | null> {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec<{
    id: string;
    name: string;
    tenant_id: string;
    tenant_name: string;
    host_id: string;
    hostname: string;
    vcpu: number;
    ram_gb: number;
    os_image_id: string;
    state: VmState;
    placement_policy_used: PlacementPolicy;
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
     WHERE vm.id = $1`,
    [vmId]
  );

  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    id: row.id,
    name: row.name,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    hostId: row.host_id,
    hostname: row.hostname,
    vcpu: row.vcpu,
    ramGb: row.ram_gb,
    osImageId: row.os_image_id,
    osImageName: getOsImageName(row.os_image_id),
    state: row.state,
    placementPolicyUsed: row.placement_policy_used,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    terminatedAt: row.terminated_at ? new Date(row.terminated_at).toISOString() : null,
  };
}

export interface CreateVmInput {
  name: string;
  tenantId?: string;
  vcpu: number;
  ramGb: number;
  osImageId: string;
  isAutoscaled?: boolean;
  reason?: string;
}

export async function createVmAtomic(
  actor: AuthUser,
  input: CreateVmInput,
  existingClient?: PoolClient
): Promise<{ vm: VmRecord; placementDecision: ReturnType<typeof selectHost> }> {
  const execute = async (client: PoolClient) => {
    // 1. Validate tenant isolation
    let resolvedTenantId = input.tenantId;
    if (actor.role === 'tenant') {
      if (!actor.tenantId) {
        throw new AppError(403, 'Tenant account is not linked to any tenant');
      }
      if (input.tenantId && input.tenantId !== actor.tenantId) {
        throw new AppError(
          403,
          'Forbidden',
          'You can only create virtual machines inside your own tenant.'
        );
      }
      resolvedTenantId = actor.tenantId;
    }
    if (!resolvedTenantId) {
      throw new AppError(400, 'Tenant is required when creating a VM');
    }

    const tenantRes = await client.query<{ id: string }>(
      `SELECT id FROM tenants WHERE id = $1`,
      [resolvedTenantId]
    );
    if (tenantRes.rows.length === 0) {
      throw new AppError(404, 'Tenant not found');
    }

    // 2. Validate OS image
    const image = SYSTEM_CONFIG.OS_IMAGES.find((img) => img.id === input.osImageId);
    if (!image) {
      throw new AppError(
        400,
        'Invalid OS image',
        `Choose one of: ${SYSTEM_CONFIG.OS_IMAGES.map((i) => i.id).join(', ')}`
      );
    }
    if (input.vcpu < image.minVcpu || input.ramGb < image.minRamGb) {
      throw new AppError(
        400,
        `${image.name} requires at least ${image.minVcpu} vCPU and ${image.minRamGb} GB RAM.`
      );
    }

    // 3. Lock hosts and compute live capacities
    const hosts = await loadHostsWithUsage(client, true);
    const activePolicy = await getActivePlacementPolicy(client);

    // 4. Execute scheduling policy (Best-Fit / First-Fit)
    const decision = selectHost(hosts, input.vcpu, input.ramGb, activePolicy);
    if (!decision.host) {
      throw new AppError(
        409,
        decision.rejectionReason || 'No host has sufficient capacity for this VM.'
      );
    }

    // 5. Insert VM record in 'running' state
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO virtual_machines (
         name, tenant_id, host_id, vcpu, ram_gb, os_image_id,
         state, placement_policy_used, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, 'running', $7, $8)
       RETURNING id`,
      [
        input.name.trim(),
        resolvedTenantId,
        decision.host.id,
        input.vcpu,
        input.ramGb,
        input.osImageId,
        activePolicy,
        actor.id,
      ]
    );

    const vmId = inserted.rows[0].id;

    // 6. Write immutable lifecycle event (starts metering clock)
    await client.query(
      `INSERT INTO vm_events (
         vm_id, tenant_id, event_type, host_id, to_host_id,
         vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
       ) VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8)`,
      [
        vmId,
        resolvedTenantId,
        input.isAutoscaled ? 'autoscaled' : 'created',
        decision.host.id,
        input.vcpu,
        input.ramGb,
        actor.id,
        input.reason || `Placed on ${decision.host.hostname} using ${activePolicy}`,
      ]
    );

    // 7. Capture utilization snapshot for heatmap
    await recordUtilizationSnapshots(client);

    const vm = await getVmById(vmId, client);
    if (!vm) throw new AppError(500, 'Failed to load created VM');

    return { vm, placementDecision: decision };
  };

  if (existingClient) return execute(existingClient);
  return withTransaction(execute);
}

export interface PatchVmActionInput {
  action: 'start' | 'stop' | 'terminate' | 'migrate';
  targetHostId?: string;
  reason?: string;
}

export async function performVmActionAtomic(
  actor: AuthUser,
  vmId: string,
  input: PatchVmActionInput
): Promise<VmRecord> {
  return withTransaction(async (client) => {
    // Lock hosts first in consistent order to eliminate deadlock risk
    const hosts = await loadHostsWithUsage(client, true);

    const existing = await getVmById(vmId, client);
    if (!existing) {
      throw new AppError(404, 'Virtual machine not found');
    }

    // Tenant isolation check
    if (actor.role === 'tenant' && existing.tenantId !== actor.tenantId) {
      throw new AppError(
        403,
        'Forbidden',
        'You do not have permission to manage another tenant\'s virtual machine.'
      );
    }

    if (input.action === 'stop') {
      if (existing.state !== 'running') {
        throw new AppError(
          409,
          `Cannot stop VM in '${existing.state}' state. Only running VMs can be stopped.`
        );
      }

      await client.query(
        `UPDATE virtual_machines SET state = 'stopped', updated_at = NOW() WHERE id = $1`,
        [vmId]
      );
      await client.query(
        `INSERT INTO vm_events (
           vm_id, tenant_id, event_type, host_id,
           vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
         ) VALUES ($1, $2, 'stopped', $3, $4, $5, $6, $7)`,
        [
          vmId,
          existing.tenantId,
          existing.hostId,
          existing.vcpu,
          existing.ramGb,
          actor.id,
          input.reason || 'VM stopped; CPU and RAM released, billing paused.',
        ]
      );
      await recordUtilizationSnapshots(client);
    } else if (input.action === 'start') {
      if (existing.state !== 'stopped') {
        throw new AppError(
          409,
          `Cannot start VM in '${existing.state}' state. Only stopped VMs can be restarted.`
        );
      }

      const assignedHost = hosts.find((h) => h.id === existing.hostId);
      if (!assignedHost) {
        throw new AppError(404, 'Assigned host not found');
      }

      const fit = canHostFit(assignedHost, existing.vcpu, existing.ramGb);
      if (!fit.fits) {
        throw new AppError(
          409,
          `Cannot restart VM on ${assignedHost.hostname}: ${fit.reason}. Free resources or ask an administrator to migrate it.`,
          `Requested ${existing.vcpu} vCPU and ${existing.ramGb} GB RAM.`
        );
      }

      await client.query(
        `UPDATE virtual_machines SET state = 'running', updated_at = NOW() WHERE id = $1`,
        [vmId]
      );
      await client.query(
        `INSERT INTO vm_events (
           vm_id, tenant_id, event_type, host_id,
           vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
         ) VALUES ($1, $2, 'started', $3, $4, $5, $6, $7)`,
        [
          vmId,
          existing.tenantId,
          existing.hostId,
          existing.vcpu,
          existing.ramGb,
          actor.id,
          input.reason || `VM restarted on ${assignedHost.hostname}.`,
        ]
      );
      await recordUtilizationSnapshots(client);
    } else if (input.action === 'terminate') {
      if (existing.state === 'terminated') {
        throw new AppError(409, 'Virtual machine is already terminated.');
      }

      await client.query(
        `UPDATE virtual_machines
         SET state = 'terminated', terminated_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [vmId]
      );
      await client.query(
        `INSERT INTO vm_events (
           vm_id, tenant_id, event_type, host_id,
           vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
         ) VALUES ($1, $2, 'terminated', $3, $4, $5, $6, $7)`,
        [
          vmId,
          existing.tenantId,
          existing.hostId,
          existing.vcpu,
          existing.ramGb,
          actor.id,
          input.reason || 'VM permanently terminated and removed from active capacity.',
        ]
      );
      await recordUtilizationSnapshots(client);
    } else if (input.action === 'migrate') {
      if (actor.role !== 'admin') {
        throw new AppError(
          403,
          'Forbidden',
          'Only administrators can perform live VM migrations.'
        );
      }
      if (existing.state !== 'running') {
        throw new AppError(
          409,
          `Cannot live-migrate VM in '${existing.state}' state. Only running VMs can be migrated.`
        );
      }
      if (!input.targetHostId) {
        throw new AppError(400, 'targetHostId is required for migration.');
      }
      if (input.targetHostId === existing.hostId) {
        throw new AppError(400, 'Target host must be different from the current host.');
      }

      const targetHost = hosts.find((h) => h.id === input.targetHostId);
      if (!targetHost) {
        throw new AppError(404, `Destination host '${input.targetHostId}' not found.`);
      }

      const fit = canHostFit(targetHost, existing.vcpu, existing.ramGb);
      if (!fit.fits) {
        throw new AppError(
          409,
          `Migration rejected: ${fit.reason}.`,
          `VM requires ${existing.vcpu} vCPU and ${existing.ramGb} GB RAM.`
        );
      }

      await client.query(
        `UPDATE virtual_machines
         SET host_id = $1, updated_at = NOW()
         WHERE id = $2`,
        [targetHost.id, vmId]
      );

      await client.query(
        `INSERT INTO migrations (vm_id, from_host_id, to_host_id, initiated_by, reason)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          vmId,
          existing.hostId,
          targetHost.id,
          actor.id,
          input.reason || 'Manual administrator live migration',
        ]
      );

      await client.query(
        `INSERT INTO vm_events (
           vm_id, tenant_id, event_type, host_id, from_host_id, to_host_id,
           vcpu_snapshot, ram_gb_snapshot, actor_user_id, reason
         ) VALUES ($1, $2, 'migrated', $3, $4, $3, $5, $6, $7, $8)`,
        [
          vmId,
          existing.tenantId,
          targetHost.id,
          existing.hostId,
          existing.vcpu,
          existing.ramGb,
          actor.id,
          input.reason || `Live migrated from ${existing.hostId} to ${targetHost.id}`,
        ]
      );
      await recordUtilizationSnapshots(client);
    }

    const updated = await getVmById(vmId, client);
    if (!updated) throw new AppError(500, 'Failed to reload updated VM');
    return updated;
  });
}
