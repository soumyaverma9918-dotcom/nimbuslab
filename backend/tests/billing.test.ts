import { describe, expect, it } from 'vitest';
import {
  BillingEventRecord,
  BillingVmRecord,
  computeTenantBill,
  computeVmBilling,
} from '../src/services/billing';

const baseVm: BillingVmRecord = {
  id: 'vm-1',
  name: 'python-lab-1',
  tenantId: 'tenant-1',
  vcpu: 4,
  ramGb: 8,
  osImageId: 'ubuntu-24.04-lts',
  state: 'stopped',
  hostId: 'host-1',
};

describe('Metering & billing engine (₹3/vCPU-hr, ₹0.50/GB-hr)', () => {
  it('bills exactly for running periods and charges zero while stopped', () => {
    const events: BillingEventRecord[] = [
      // Run 1: 1 hour (4 vCPU * ₹3 = ₹12, 8 GB * ₹0.50 = ₹4 => ₹16)
      {
        id: 1,
        vmId: 'vm-1',
        eventType: 'created',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 2,
        vmId: 'vm-1',
        eventType: 'stopped',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T01:00:00.000Z',
      },
      // Stopped for 10 hours (should cost ₹0!)
      // Run 2: 30 minutes (₹8)
      {
        id: 3,
        vmId: 'vm-1',
        eventType: 'started',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T11:00:00.000Z',
      },
      {
        id: 4,
        vmId: 'vm-1',
        eventType: 'stopped',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T11:30:00.000Z',
      },
    ];

    const summary = computeVmBilling(
      baseVm,
      events,
      new Date('2026-12-25T20:00:00.000Z') // long after stop
    );

    expect(summary.totalRunningHours).toBe(1.5);
    expect(summary.cpuCost).toBe(18); // 4 * 1.5 * 3
    expect(summary.ramCost).toBe(6); // 8 * 1.5 * 0.5
    expect(summary.totalCost).toBe(24);
    expect(summary.periods).toHaveLength(2);
  });

  it('prevents double-counting duplicate started events and ignores migration splits', () => {
    const runningVm: BillingVmRecord = { ...baseVm, state: 'running' };
    const events: BillingEventRecord[] = [
      {
        id: 1,
        vmId: 'vm-1',
        eventType: 'created',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 2,
        vmId: 'vm-1',
        eventType: 'started', // duplicate start while already running
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:30:00.000Z',
      },
      {
        id: 3,
        vmId: 'vm-1',
        eventType: 'migrated', // live migration keeps running continuously
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T01:00:00.000Z',
      },
    ];

    const summary = computeVmBilling(
      runningVm,
      events,
      new Date('2026-12-25T02:00:00.000Z')
    );

    expect(summary.periods).toHaveLength(1);
    expect(summary.totalRunningHours).toBe(2);
    expect(summary.totalCost).toBe(32); // 2 * (12 + 4)
  });

  it('stops billing permanently when VM is terminated', () => {
    const terminatedVm: BillingVmRecord = { ...baseVm, state: 'terminated' };
    const events: BillingEventRecord[] = [
      {
        id: 1,
        vmId: 'vm-1',
        eventType: 'created',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 2,
        vmId: 'vm-1',
        eventType: 'terminated',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:30:00.000Z',
      },
    ];

    const report = computeTenantBill(
      'tenant-1',
      [terminatedVm],
      events,
      new Date('2026-12-25T10:00:00.000Z')
    );

    expect(report.totalRunningHours).toBe(0.5);
    expect(report.totalCpuCost).toBe(6);
    expect(report.totalRamCost).toBe(2);
    expect(report.totalCost).toBe(8);
  });

  it('isolates billing strictly to the requested tenant', () => {
    const otherVm: BillingVmRecord = {
      ...baseVm,
      id: 'vm-2',
      tenantId: 'tenant-2',
      state: 'running',
    };
    const events: BillingEventRecord[] = [
      {
        id: 1,
        vmId: 'vm-1',
        eventType: 'created',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:00:00.000Z',
      },
      {
        id: 2,
        vmId: 'vm-1',
        eventType: 'stopped',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T01:00:00.000Z',
      },
      {
        id: 3,
        vmId: 'vm-2',
        eventType: 'created',
        vcpuSnapshot: 4,
        ramGbSnapshot: 8,
        occurredAt: '2026-12-25T00:00:00.000Z',
      },
    ];

    const report = computeTenantBill(
      'tenant-1',
      [baseVm, otherVm],
      events,
      new Date('2026-12-25T05:00:00.000Z')
    );

    expect(report.vmBreakdown).toHaveLength(1);
    expect(report.vmBreakdown[0].vmId).toBe('vm-1');
    expect(report.totalCost).toBe(16);
  });
});
