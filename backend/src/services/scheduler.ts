import { HostState, PlacementPolicy, SYSTEM_CONFIG } from '../config/system.config';

export interface HostCapacitySnapshot {
  id: string;
  hostname: string;
  status: HostState;
  physicalCpu: number;
  physicalRamGb: number;
  virtualCpuCapacity: number;
  virtualRamCapacityGb: number;
  allocatedCpu: number;
  allocatedRamGb: number;
  runningVmCount: number;
}

export interface HostFitResult {
  fits: boolean;
  freeCpu: number;
  freeRamGb: number;
  cpuOk: boolean;
  ramOk: boolean;
  reason?: string;
}

export interface PlacementDecision {
  host: HostCapacitySnapshot | null;
  policyUsed: PlacementPolicy;
  rejectionReason: string | null;
  evaluatedHosts: Array<{
    hostId: string;
    hostname: string;
    status: HostState;
    freeCpu: number;
    freeRamGb: number;
    eligible: boolean;
    reason?: string;
  }>;
}

export interface RunningVmForPacking {
  id: string;
  name: string;
  hostId: string;
  vcpu: number;
  ramGb: number;
}

export interface ConsolidationMove {
  vmId: string;
  vmName: string;
  fromHostId: string;
  toHostId: string;
  vcpu: number;
  ramGb: number;
}

export interface ConsolidationPlan {
  moves: ConsolidationMove[];
  activeHostIds: string[];
  emptyHostIdsToPowerOff: string[];
  estimatedWattsSaved: number;
}

/**
 * Checks whether a single host can accommodate a VM request.
 * CPU may be overcommitted up to virtualCpuCapacity (16 * 1.5 = 24 vCPU).
 * RAM is NEVER overcommitted (strictly capped at 32 GB physical RAM).
 */
export function canHostFit(
  host: HostCapacitySnapshot,
  requestedVcpu: number,
  requestedRamGb: number
): HostFitResult {
  const freeCpu = host.virtualCpuCapacity - host.allocatedCpu;
  const freeRamGb = host.virtualRamCapacityGb - host.allocatedRamGb;

  if (host.status !== 'active') {
    return {
      fits: false,
      freeCpu,
      freeRamGb,
      cpuOk: false,
      ramOk: false,
      reason: `${host.hostname} is powered off`,
    };
  }

  const cpuOk = freeCpu >= requestedVcpu;
  const ramOk = freeRamGb >= requestedRamGb;

  if (!cpuOk && !ramOk) {
    return {
      fits: false,
      freeCpu,
      freeRamGb,
      cpuOk,
      ramOk,
      reason: `${host.hostname} has only ${freeCpu} free vCPU and ${freeRamGb} GB free RAM`,
    };
  }

  if (!ramOk) {
    return {
      fits: false,
      freeCpu,
      freeRamGb,
      cpuOk,
      ramOk,
      reason: `${host.hostname} has only ${freeRamGb} GB free RAM`,
    };
  }

  if (!cpuOk) {
    return {
      fits: false,
      freeCpu,
      freeRamGb,
      cpuOk,
      ramOk,
      reason: `${host.hostname} has only ${freeCpu} free vCPU`,
    };
  }

  return {
    fits: true,
    freeCpu,
    freeRamGb,
    cpuOk: true,
    ramOk: true,
  };
}

/**
 * Generates an exact, human-readable rejection message matching the PDF examples
 * (e.g. "No host has 12 GB free RAM").
 */
export function buildPlacementRejectionReason(
  hosts: HostCapacitySnapshot[],
  requestedVcpu: number,
  requestedRamGb: number
): string {
  const activeHosts = hosts.filter((h) => h.status === 'active');
  if (activeHosts.length === 0) {
    return 'All physical hosts are currently powered off. Power on a host before creating a VM.';
  }

  const maxFreeCpu = Math.max(...activeHosts.map((h) => h.virtualCpuCapacity - h.allocatedCpu));
  const maxFreeRam = Math.max(
    ...activeHosts.map((h) => h.virtualRamCapacityGb - h.allocatedRamGb)
  );

  const anyHasCpu = activeHosts.some(
    (h) => h.virtualCpuCapacity - h.allocatedCpu >= requestedVcpu
  );
  const anyHasRam = activeHosts.some(
    (h) => h.virtualRamCapacityGb - h.allocatedRamGb >= requestedRamGb
  );

  const poweredOffCount = hosts.length - activeHosts.length;
  const poweredOffHint =
    poweredOffCount > 0
      ? ` (${poweredOffCount} powered-off host${poweredOffCount > 1 ? 's' : ''} excluded)`
      : '';

  if (!anyHasRam && anyHasCpu) {
    return `No host has ${requestedRamGb} GB free RAM. Highest available on a single host is ${maxFreeRam} GB.${poweredOffHint}`;
  }

  if (!anyHasCpu && anyHasRam) {
    return `No host has ${requestedVcpu} free vCPU. Highest available on a single host is ${maxFreeCpu} vCPU.${poweredOffHint}`;
  }

  if (!anyHasCpu && !anyHasRam) {
    return `No host has ${requestedVcpu} free vCPU and ${requestedRamGb} GB free RAM. Max free on any active host is ${maxFreeCpu} vCPU / ${maxFreeRam} GB RAM.${poweredOffHint}`;
  }

  // Edge case: some host has enough CPU and another has enough RAM, but no single host has both
  return `No single active host has both ${requestedVcpu} free vCPU and ${requestedRamGb} GB free RAM simultaneously (fragmented capacity).${poweredOffHint}`;
}

/**
 * Selects a destination host using the active placement policy:
 * - first-fit: first active host (ordered by id) with enough free vCPU and RAM
 * - best-fit: active host leaving the least wasted leftover capacity after placement
 *   (normalized remaining RAM + remaining vCPU score, tie-broken by remaining RAM, then vCPU, then id)
 */
export function selectHost(
  hosts: HostCapacitySnapshot[],
  requestedVcpu: number,
  requestedRamGb: number,
  policy: PlacementPolicy,
  excludeHostId?: string
): PlacementDecision {
  const ordered = [...hosts]
    .filter((h) => h.id !== excludeHostId)
    .sort((a, b) => a.id.localeCompare(b.id));

  const evaluatedHosts = ordered.map((host) => {
    const check = canHostFit(host, requestedVcpu, requestedRamGb);
    return {
      hostId: host.id,
      hostname: host.hostname,
      status: host.status,
      freeCpu: check.freeCpu,
      freeRamGb: check.freeRamGb,
      eligible: check.fits,
      ...(check.reason ? { reason: check.reason } : {}),
    };
  });

  const eligibleHosts = ordered.filter(
    (host) => canHostFit(host, requestedVcpu, requestedRamGb).fits
  );

  if (eligibleHosts.length === 0) {
    return {
      host: null,
      policyUsed: policy,
      rejectionReason: buildPlacementRejectionReason(ordered, requestedVcpu, requestedRamGb),
      evaluatedHosts,
    };
  }

  if (policy === 'first-fit') {
    return {
      host: eligibleHosts[0],
      policyUsed: policy,
      rejectionReason: null,
      evaluatedHosts,
    };
  }

  // Best-Fit: pick the host that minimizes leftover normalized slack after placing this VM
  const bestHost = [...eligibleHosts].sort((a, b) => {
    const remRamA = a.virtualRamCapacityGb - (a.allocatedRamGb + requestedRamGb);
    const remRamB = b.virtualRamCapacityGb - (b.allocatedRamGb + requestedRamGb);
    const remCpuA = a.virtualCpuCapacity - (a.allocatedCpu + requestedVcpu);
    const remCpuB = b.virtualCpuCapacity - (b.allocatedCpu + requestedVcpu);

    const scoreA =
      remRamA / a.virtualRamCapacityGb + remCpuA / a.virtualCpuCapacity;
    const scoreB =
      remRamB / b.virtualRamCapacityGb + remCpuB / b.virtualCpuCapacity;

    if (Math.abs(scoreA - scoreB) > 1e-9) return scoreA - scoreB;
    if (remRamA !== remRamB) return remRamA - remRamB;
    if (remCpuA !== remCpuB) return remCpuA - remCpuB;
    return a.id.localeCompare(b.id);
  })[0];

  return {
    host: bestHost,
    policyUsed: policy,
    rejectionReason: null,
    evaluatedHosts,
  };
}

/**
 * Bonus Feature: Host Consolidation Planner (First-Fit Decreasing bin-packing).
 * Packs all running VMs onto the minimum number of hosts in ascending host ID order
 * and marks any empty hosts to be powered off for energy savings.
 */
export function buildConsolidationPlan(
  hosts: HostCapacitySnapshot[],
  runningVms: RunningVmForPacking[]
): ConsolidationPlan {
  const orderedHosts = [...hosts].sort((a, b) => a.id.localeCompare(b.id));
  const capacityState = orderedHosts.map((h) => ({
    id: h.id,
    cpuCap: h.virtualCpuCapacity,
    ramCap: h.virtualRamCapacityGb,
    cpuUsed: 0,
    ramUsed: 0,
    vmCount: 0,
  }));

  // Sort largest VMs first (RAM descending, then vCPU descending)
  const sortedVms = [...runningVms].sort((a, b) => {
    if (b.ramGb !== a.ramGb) return b.ramGb - a.ramGb;
    if (b.vcpu !== a.vcpu) return b.vcpu - a.vcpu;
    return a.id.localeCompare(b.id);
  });

  const moves: ConsolidationMove[] = [];

  for (const vm of sortedVms) {
    const target = capacityState.find(
      (h) => h.cpuCap - h.cpuUsed >= vm.vcpu && h.ramCap - h.ramUsed >= vm.ramGb
    );
    if (!target) {
      // Keep VM where it is if bin-packing cannot place it more tightly
      const current = capacityState.find((h) => h.id === vm.hostId);
      if (current) {
        current.cpuUsed += vm.vcpu;
        current.ramUsed += vm.ramGb;
        current.vmCount += 1;
      }
      continue;
    }

    target.cpuUsed += vm.vcpu;
    target.ramUsed += vm.ramGb;
    target.vmCount += 1;

    if (target.id !== vm.hostId) {
      moves.push({
        vmId: vm.id,
        vmName: vm.name,
        fromHostId: vm.hostId,
        toHostId: target.id,
        vcpu: vm.vcpu,
        ramGb: vm.ramGb,
      });
    }
  }

  const activeHostIds = capacityState.filter((h) => h.vmCount > 0).map((h) => h.id);
  const emptyHostIdsToPowerOff = capacityState
    .filter((h) => h.vmCount === 0)
    .map((h) => h.id);

  // Always keep at least 1 host active if there are no running VMs at all
  if (activeHostIds.length === 0 && emptyHostIdsToPowerOff.length > 0) {
    const keepActive = emptyHostIdsToPowerOff.shift()!;
    activeHostIds.push(keepActive);
  }

  const estimatedWattsSaved =
    emptyHostIdsToPowerOff.length * SYSTEM_CONFIG.ESTIMATED_IDLE_HOST_WATTS;

  return {
    moves,
    activeHostIds,
    emptyHostIdsToPowerOff,
    estimatedWattsSaved,
  };
}
