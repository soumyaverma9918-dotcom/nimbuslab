import { SYSTEM_CONFIG, VmState } from '../config/system.config';

export type VmEventType =
  | 'created'
  | 'started'
  | 'stopped'
  | 'terminated'
  | 'migrated'
  | 'autoscaled';

export interface BillingVmRecord {
  id: string;
  name: string;
  tenantId: string;
  vcpu: number;
  ramGb: number;
  osImageId: string;
  state: VmState;
  hostId: string;
}

export interface BillingEventRecord {
  id: number | string;
  vmId: string;
  eventType: VmEventType;
  vcpuSnapshot: number;
  ramGbSnapshot: number;
  occurredAt: Date | string;
}

export interface RunningInterval {
  startedAt: string;
  stoppedAt: string;
  isActive: boolean;
  durationSeconds: number;
  durationHours: number;
  vcpu: number;
  ramGb: number;
  cpuCost: number;
  ramCost: number;
  totalCost: number;
}

export interface VmBillSummary {
  vmId: string;
  vmName: string;
  state: VmState;
  hostId: string;
  vcpu: number;
  ramGb: number;
  osImageId: string;
  totalRunningSeconds: number;
  totalRunningHours: number;
  cpuCost: number;
  ramCost: number;
  totalCost: number;
  periods: RunningInterval[];
}

export interface TenantBillReport {
  tenantId: string;
  currency: string;
  currencySymbol: string;
  rates: {
    cpuPerVcpuHour: number;
    ramPerGbHour: number;
  };
  generatedAt: string;
  totalRunningHours: number;
  totalCpuCost: number;
  totalRamCost: number;
  totalCost: number;
  vmBreakdown: VmBillSummary[];
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundHours(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Computes metered billing for a single VM strictly from its event log.
 *
 * State machine guarantees:
 * - Only Running periods are billed (never elapsed time since VM creation).
 * - Duplicate 'started' events while already running are ignored (prevents double-counting).
 * - Duplicate 'stopped' or 'terminated' events while already stopped are ignored.
 * - Stopped VMs stop accumulating charges immediately at their 'stopped' timestamp.
 */
export function computeVmBilling(
  vm: BillingVmRecord,
  events: BillingEventRecord[],
  now: Date = new Date()
): VmBillSummary {
  const vmEvents = events
    .filter((e) => e.vmId === vm.id)
    .sort((a, b) => {
      const timeDiff = new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return Number(a.id) - Number(b.id);
    });

  const periods: RunningInterval[] = [];
  let activeStart: {
    time: Date;
    vcpu: number;
    ramGb: number;
  } | null = null;

  const pushInterval = (start: Date, end: Date, vcpu: number, ramGb: number, isActive: boolean) => {
    const durationMs = Math.max(0, end.getTime() - start.getTime());
    const durationSeconds = durationMs / 1000;
    const durationHours = durationSeconds / 3600;
    const cpuCost = durationHours * vcpu * SYSTEM_CONFIG.CPU_COST_PER_VCPU_HOUR;
    const ramCost = durationHours * ramGb * SYSTEM_CONFIG.RAM_COST_PER_GB_HOUR;

    periods.push({
      startedAt: start.toISOString(),
      stoppedAt: end.toISOString(),
      isActive,
      durationSeconds: Math.round(durationSeconds * 100) / 100,
      durationHours: roundHours(durationHours),
      vcpu,
      ramGb,
      cpuCost: roundCurrency(cpuCost),
      ramCost: roundCurrency(ramCost),
      totalCost: roundCurrency(cpuCost + ramCost),
    });
  };

  for (const event of vmEvents) {
    const eventTime = new Date(event.occurredAt);
    const vcpu = event.vcpuSnapshot || vm.vcpu;
    const ramGb = event.ramGbSnapshot || vm.ramGb;

    if (
      event.eventType === 'created' ||
      event.eventType === 'autoscaled' ||
      event.eventType === 'started'
    ) {
      // Only open a new billing interval if not already running (avoids double-counting)
      if (!activeStart) {
        activeStart = { time: eventTime, vcpu, ramGb };
      }
    } else if (event.eventType === 'stopped' || event.eventType === 'terminated') {
      // Close the currently active running interval
      if (activeStart) {
        pushInterval(activeStart.time, eventTime, activeStart.vcpu, activeStart.ramGb, false);
        activeStart = null;
      }
    }
    // 'migrated' keeps the VM running continuously — do not split or double-count!
  }

  // If still open and the VM is running right now, accrue up to `now`
  if (activeStart && vm.state === 'running') {
    pushInterval(activeStart.time, now, activeStart.vcpu, activeStart.ramGb, true);
  }

  const totalRunningSeconds = periods.reduce((sum, p) => sum + p.durationSeconds, 0);
  const rawCpuCost = periods.reduce(
    (sum, p) =>
      sum + (p.durationSeconds / 3600) * p.vcpu * SYSTEM_CONFIG.CPU_COST_PER_VCPU_HOUR,
    0
  );
  const rawRamCost = periods.reduce(
    (sum, p) =>
      sum + (p.durationSeconds / 3600) * p.ramGb * SYSTEM_CONFIG.RAM_COST_PER_GB_HOUR,
    0
  );

  return {
    vmId: vm.id,
    vmName: vm.name,
    state: vm.state,
    hostId: vm.hostId,
    vcpu: vm.vcpu,
    ramGb: vm.ramGb,
    osImageId: vm.osImageId,
    totalRunningSeconds: Math.round(totalRunningSeconds * 100) / 100,
    totalRunningHours: roundHours(totalRunningSeconds / 3600),
    cpuCost: roundCurrency(rawCpuCost),
    ramCost: roundCurrency(rawRamCost),
    totalCost: roundCurrency(rawCpuCost + rawRamCost),
    periods,
  };
}

/**
 * Generates the complete itemized bill for a tenant using only event-log Running periods.
 */
export function computeTenantBill(
  tenantId: string,
  vms: BillingVmRecord[],
  events: BillingEventRecord[],
  now: Date = new Date()
): TenantBillReport {
  const tenantVms = vms.filter((vm) => vm.tenantId === tenantId);
  const vmBreakdown = tenantVms.map((vm) => computeVmBilling(vm, events, now));

  const totalRunningSeconds = vmBreakdown.reduce((sum, v) => sum + v.totalRunningSeconds, 0);
  const totalCpuCost = vmBreakdown.reduce((sum, v) => sum + v.cpuCost, 0);
  const totalRamCost = vmBreakdown.reduce((sum, v) => sum + v.ramCost, 0);
  const totalCost = totalCpuCost + totalRamCost;

  return {
    tenantId,
    currency: SYSTEM_CONFIG.CURRENCY,
    currencySymbol: SYSTEM_CONFIG.CURRENCY_SYMBOL,
    rates: {
      cpuPerVcpuHour: SYSTEM_CONFIG.CPU_COST_PER_VCPU_HOUR,
      ramPerGbHour: SYSTEM_CONFIG.RAM_COST_PER_GB_HOUR,
    },
    generatedAt: now.toISOString(),
    totalRunningHours: roundHours(totalRunningSeconds / 3600),
    totalCpuCost: roundCurrency(totalCpuCost),
    totalRamCost: roundCurrency(totalRamCost),
    totalCost: roundCurrency(totalCost),
    vmBreakdown,
  };
}
