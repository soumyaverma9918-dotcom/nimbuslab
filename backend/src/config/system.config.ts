/**
 * NimbusLab — Centralized System Configuration
 *
 * SINGLE SOURCE OF TRUTH for every parameter defined on Page 1 of:
 * "Cloud Hackathon 2026 — Problem 1: NimbusLab"
 *
 * Never scatter or hardcode these values anywhere else in the codebase.
 * Changing a value here immediately reflects across scheduling, billing,
 * host initialization checks, and the frontend dashboard (via GET /api/config).
 */

export const PLACEMENT_POLICIES = ['best-fit', 'first-fit'] as const;
export type PlacementPolicy = (typeof PLACEMENT_POLICIES)[number];

export const VM_STATES = ['running', 'stopped', 'terminated'] as const;
export type VmState = (typeof VM_STATES)[number];

export const HOST_STATES = ['active', 'powered_off'] as const;
export type HostState = (typeof HOST_STATES)[number];

export interface OsImageSpec {
  id: string;
  name: string;
  family: string;
  version: string;
  architecture: string;
  minVcpu: number;
  minRamGb: number;
  description: string;
}

export const SYSTEM_CONFIG = {
  /** Hackathon metadata */
  PROJECT_NAME: 'NimbusLab',
  PROBLEM_NUMBER: 1,

  /** Physical cluster specifications (PDF Page 1) */
  PHYSICAL_HOST_COUNT: 4,
  PHYSICAL_CPU_PER_HOST: 16,
  PHYSICAL_RAM_PER_HOST_GB: 32,

  /** Virtualization & overcommit rules (PDF Page 1) */
  CPU_OVERCOMMIT_RATIO: 1.5,
  ALLOW_RAM_OVERCOMMIT: false,

  /** Derived per-host virtual capacities */
  get VIRTUAL_CPU_PER_HOST(): number {
    return this.PHYSICAL_CPU_PER_HOST * this.CPU_OVERCOMMIT_RATIO; // 24 vCPU
  },
  get VIRTUAL_RAM_PER_HOST_GB(): number {
    return this.PHYSICAL_RAM_PER_HOST_GB; // 32 GB (no RAM overcommit)
  },

  /** Cluster-wide totals */
  get TOTAL_PHYSICAL_CPU(): number {
    return this.PHYSICAL_HOST_COUNT * this.PHYSICAL_CPU_PER_HOST; // 64 cores
  },
  get TOTAL_VIRTUAL_CPU(): number {
    return this.PHYSICAL_HOST_COUNT * this.VIRTUAL_CPU_PER_HOST; // 96 vCPU
  },
  get TOTAL_RAM_GB(): number {
    return this.PHYSICAL_HOST_COUNT * this.PHYSICAL_RAM_PER_HOST_GB; // 128 GB
  },

  /** Placement / scheduling policy (PDF Page 1) */
  DEFAULT_PLACEMENT_POLICY: 'best-fit' as PlacementPolicy,
  AVAILABLE_PLACEMENT_POLICIES: PLACEMENT_POLICIES,

  /** Measured service / billing rates in INR (PDF Page 1) */
  CURRENCY: 'INR',
  CURRENCY_SYMBOL: '₹',
  CPU_COST_PER_VCPU_HOUR: 3,
  RAM_COST_PER_GB_HOUR: 0.5,

  /** Energy estimate used by the Bonus Host Consolidation feature */
  ESTIMATED_IDLE_HOST_WATTS: 120,

  /** Auto-scaling guardrails (Bonus feature) */
  DEFAULT_AUTOSCALE_CPU_THRESHOLD_PERCENT: 75,
  MAX_VMS_PER_AUTOSCALE_GROUP: 8,

  /** Physical host definitions initialized into PostgreSQL */
  INITIAL_HOSTS: [
    { id: 'host-1', hostname: 'nimbus-node-01.abes.lab', rack: 'Rack-A1', zone: 'zone-a' },
    { id: 'host-2', hostname: 'nimbus-node-02.abes.lab', rack: 'Rack-A2', zone: 'zone-a' },
    { id: 'host-3', hostname: 'nimbus-node-03.abes.lab', rack: 'Rack-B1', zone: 'zone-b' },
    { id: 'host-4', hostname: 'nimbus-node-04.abes.lab', rack: 'Rack-B2', zone: 'zone-b' },
  ] as const,

  /** OS Image catalog (PDF requires at least 4 images) */
  OS_IMAGES: [
    {
      id: 'ubuntu-24.04-lts',
      name: 'Ubuntu 24.04 LTS',
      family: 'Ubuntu',
      version: '24.04',
      architecture: 'x86_64',
      minVcpu: 1,
      minRamGb: 1,
      description: 'General-purpose Linux lab image with Python 3.12, GCC, and SSH.',
    },
    {
      id: 'ubuntu-22.04-lts',
      name: 'Ubuntu 22.04 LTS',
      family: 'Ubuntu',
      version: '22.04',
      architecture: 'x86_64',
      minVcpu: 1,
      minRamGb: 1,
      description: 'Stable Ubuntu release pre-configured for Docker and Node.js labs.',
    },
    {
      id: 'debian-12-bookworm',
      name: 'Debian 12 Bookworm',
      family: 'Debian',
      version: '12',
      architecture: 'x86_64',
      minVcpu: 1,
      minRamGb: 1,
      description: 'Minimal, rock-solid server image suited for networking and OS labs.',
    },
    {
      id: 'rocky-linux-9',
      name: 'Rocky Linux 9',
      family: 'RHEL',
      version: '9.4',
      architecture: 'x86_64',
      minVcpu: 2,
      minRamGb: 2,
      description: 'Enterprise RHEL-compatible image for sysadmin and database coursework.',
    },
    {
      id: 'alpine-3.20',
      name: 'Alpine Linux 3.20',
      family: 'Alpine',
      version: '3.20',
      architecture: 'x86_64',
      minVcpu: 1,
      minRamGb: 1,
      description: 'Ultra-lightweight container-friendly Linux image for rapid boot.',
    },
  ] as OsImageSpec[],
} as const;

export function getPublicSystemConfig(activePolicy: PlacementPolicy) {
  return {
    projectName: SYSTEM_CONFIG.PROJECT_NAME,
    problemNumber: SYSTEM_CONFIG.PROBLEM_NUMBER,
    physicalHostCount: SYSTEM_CONFIG.PHYSICAL_HOST_COUNT,
    physicalCpuPerHost: SYSTEM_CONFIG.PHYSICAL_CPU_PER_HOST,
    physicalRamPerHostGb: SYSTEM_CONFIG.PHYSICAL_RAM_PER_HOST_GB,
    cpuOvercommitRatio: SYSTEM_CONFIG.CPU_OVERCOMMIT_RATIO,
    virtualCpuPerHost: SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST,
    virtualRamPerHostGb: SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB,
    allowRamOvercommit: SYSTEM_CONFIG.ALLOW_RAM_OVERCOMMIT,
    totalPhysicalCpu: SYSTEM_CONFIG.TOTAL_PHYSICAL_CPU,
    totalVirtualCpu: SYSTEM_CONFIG.TOTAL_VIRTUAL_CPU,
    totalRamGb: SYSTEM_CONFIG.TOTAL_RAM_GB,
    defaultPlacementPolicy: SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY,
    activePlacementPolicy: activePolicy,
    availablePlacementPolicies: SYSTEM_CONFIG.AVAILABLE_PLACEMENT_POLICIES,
    currency: SYSTEM_CONFIG.CURRENCY,
    currencySymbol: SYSTEM_CONFIG.CURRENCY_SYMBOL,
    cpuCostPerVcpuHour: SYSTEM_CONFIG.CPU_COST_PER_VCPU_HOUR,
    ramCostPerGbHour: SYSTEM_CONFIG.RAM_COST_PER_GB_HOUR,
    estimatedIdleHostWatts: SYSTEM_CONFIG.ESTIMATED_IDLE_HOST_WATTS,
    osImages: SYSTEM_CONFIG.OS_IMAGES,
  };
}
