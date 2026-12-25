import { describe, expect, it } from 'vitest';
import { SYSTEM_CONFIG } from '../src/config/system.config';
import {
  buildConsolidationPlan,
  canHostFit,
  HostCapacitySnapshot,
  selectHost,
} from '../src/services/scheduler';

function makeEmptyHosts(): HostCapacitySnapshot[] {
  return SYSTEM_CONFIG.INITIAL_HOSTS.map((h) => ({
    id: h.id,
    hostname: h.hostname,
    status: 'active',
    physicalCpu: SYSTEM_CONFIG.PHYSICAL_CPU_PER_HOST,
    physicalRamGb: SYSTEM_CONFIG.PHYSICAL_RAM_PER_HOST_GB,
    virtualCpuCapacity: SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST,
    virtualRamCapacityGb: SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB,
    allocatedCpu: 0,
    allocatedRamGb: 0,
    runningVmCount: 0,
  }));
}

describe('System configuration invariants (PDF Page 1)', () => {
  it('initializes exactly 4 hosts with 16 physical cores, 24 vCPU (1.5x), and 32 GB RAM', () => {
    expect(SYSTEM_CONFIG.PHYSICAL_HOST_COUNT).toBe(4);
    expect(SYSTEM_CONFIG.INITIAL_HOSTS).toHaveLength(4);
    expect(SYSTEM_CONFIG.PHYSICAL_CPU_PER_HOST).toBe(16);
    expect(SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO).toBe(1.5);
    expect(SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST).toBe(24);
    expect(SYSTEM_CONFIG.PHYSICAL_RAM_PER_HOST_GB).toBe(32);
    expect(SYSTEM_CONFIG.ALLOW_RAM_OVERCOMMIT).toBe(false);
    expect(SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY).toBe('best-fit');
    expect(SYSTEM_CONFIG.CPU_COST_PER_VCPU_HOUR).toBe(3);
    expect(SYSTEM_CONFIG.RAM_COST_PER_GB_HOUR).toBe(0.5);
    expect(SYSTEM_CONFIG.OS_IMAGES.length).toBeGreaterThanOrEqual(4);
  });
});

describe('Host capacity & overcommit rules', () => {
  it('allows CPU overcommit strictly up to 24 vCPU per host', () => {
    const [host] = makeEmptyHosts();
    host.allocatedCpu = 20;
    expect(canHostFit(host, 4, 2).fits).toBe(true);
    const over = canHostFit(host, 5, 2);
    expect(over.fits).toBe(false);
    expect(over.reason).toContain('4 free vCPU');
  });

  it('never allows RAM overcommit above 32 GB physical RAM', () => {
    const [host] = makeEmptyHosts();
    host.allocatedRamGb = 24;
    expect(canHostFit(host, 2, 8).fits).toBe(true);
    const over = canHostFit(host, 2, 9);
    expect(over.fits).toBe(false);
    expect(over.reason).toContain('8 GB free RAM');
  });

  it('rejects placement on powered-off hosts', () => {
    const [host] = makeEmptyHosts();
    host.status = 'powered_off';
    const check = canHostFit(host, 1, 1);
    expect(check.fits).toBe(false);
    expect(check.reason).toContain('powered off');
  });
});

describe('Best-Fit vs First-Fit scheduling', () => {
  it('Best-Fit selects the tightest-fitting host leaving minimal wasted slack', () => {
    const hosts = makeEmptyHosts();
    // host-1: 20 vCPU free, 28 GB free
    hosts[0].allocatedCpu = 4;
    hosts[0].allocatedRamGb = 4;
    // host-2: 6 vCPU free, 10 GB free  <-- tightest fit for 4 vCPU / 8 GB
    hosts[1].allocatedCpu = 18;
    hosts[1].allocatedRamGb = 22;
    // host-3: 12 vCPU free, 16 GB free
    hosts[2].allocatedCpu = 12;
    hosts[2].allocatedRamGb = 16;

    const decision = selectHost(hosts, 4, 8, 'best-fit');
    expect(decision.host?.id).toBe('host-2');
    expect(decision.rejectionReason).toBeNull();
  });

  it('First-Fit selects the first eligible host in order', () => {
    const hosts = makeEmptyHosts();
    hosts[0].allocatedCpu = 4;
    hosts[0].allocatedRamGb = 4;
    hosts[1].allocatedCpu = 18;
    hosts[1].allocatedRamGb = 22;

    const decision = selectHost(hosts, 4, 8, 'first-fit');
    expect(decision.host?.id).toBe('host-1');
  });

  it('returns exact RAM rejection message when no host fits', () => {
    const hosts = makeEmptyHosts();
    for (const h of hosts) {
      h.allocatedRamGb = 24; // only 8 GB free on every host
    }
    const decision = selectHost(hosts, 2, 12, 'best-fit');
    expect(decision.host).toBeNull();
    expect(decision.rejectionReason).toContain('No host has 12 GB free RAM');
    expect(decision.rejectionReason).toContain('8 GB');
  });

  it('excludes source host when choosing migration destination', () => {
    const hosts = makeEmptyHosts();
    hosts[0].allocatedCpu = 18;
    hosts[0].allocatedRamGb = 22;
    const decision = selectHost(hosts, 2, 4, 'best-fit', 'host-1');
    expect(decision.host?.id).not.toBe('host-1');
  });
});

describe('Bonus: Host consolidation planner', () => {
  it('packs scattered VMs onto fewer hosts and powers off empty hosts', () => {
    const hosts = makeEmptyHosts();
    const runningVms = [
      { id: 'vm-1', name: 'lab-1', hostId: 'host-1', vcpu: 4, ramGb: 8 },
      { id: 'vm-2', name: 'lab-2', hostId: 'host-2', vcpu: 4, ramGb: 8 },
      { id: 'vm-3', name: 'lab-3', hostId: 'host-3', vcpu: 4, ramGb: 8 },
      { id: 'vm-4', name: 'lab-4', hostId: 'host-4', vcpu: 2, ramGb: 4 },
    ];

    const plan = buildConsolidationPlan(hosts, runningVms);
    expect(plan.activeHostIds).toEqual(['host-1']);
    expect(plan.emptyHostIdsToPowerOff).toEqual(['host-2', 'host-3', 'host-4']);
    expect(plan.moves).toHaveLength(3);
    expect(plan.estimatedWattsSaved).toBe(3 * SYSTEM_CONFIG.ESTIMATED_IDLE_HOST_WATTS);
  });
});
