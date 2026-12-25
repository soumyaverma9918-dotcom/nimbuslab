export type PlacementPolicy = 'best-fit' | 'first-fit';
export type VmState = 'running' | 'stopped' | 'terminated';
export type HostState = 'active' | 'powered_off';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'tenant';
  tenantId: string | null;
  tenantName?: string | null;
}

export interface OsImage {
  id: string;
  name: string;
  family: string;
  version: string;
  architecture: string;
  minVcpu: number;
  minRamGb: number;
  description: string;
}

export interface SystemConfig {
  projectName: string;
  problemNumber: number;
  physicalHostCount: number;
  physicalCpuPerHost: number;
  physicalRamPerHostGb: number;
  cpuOvercommitRatio: number;
  virtualCpuPerHost: number;
  virtualRamPerHostGb: number;
  allowRamOvercommit: boolean;
  totalPhysicalCpu: number;
  totalVirtualCpu: number;
  totalRamGb: number;
  defaultPlacementPolicy: PlacementPolicy;
  activePlacementPolicy: PlacementPolicy;
  availablePlacementPolicies: PlacementPolicy[];
  currency: string;
  currencySymbol: string;
  cpuCostPerVcpuHour: number;
  ramCostPerGbHour: number;
  estimatedIdleHostWatts: number;
  osImages: OsImage[];
}

export interface Host {
  id: string;
  hostname: string;
  rack: string;
  zone: string;
  status: HostState;
  physicalCpu: number;
  physicalRamGb: number;
  virtualCpuCapacity: number;
  virtualRamCapacityGb: number;
  allocatedCpu: number;
  allocatedRamGb: number;
  freeCpu: number;
  freeRamGb: number;
  runningVmCount: number;
  stoppedVmCount: number;
  totalVmCount: number;
  cpuUtilizationPercent: number;
  ramUtilizationPercent: number;
  utilizationPercent: number;
  updatedAt: string;
}

export interface HostsSummary {
  totalHosts: number;
  activeHosts: number;
  poweredOffHosts: number;
  totalPhysicalCpu: number;
  totalVirtualCpu: number;
  totalAllocatedCpu: number;
  totalFreeCpu: number;
  totalRamGb: number;
  totalAllocatedRamGb: number;
  totalFreeRamGb: number;
  totalRunningVms: number;
  activePlacementPolicy: PlacementPolicy;
}

export interface VirtualMachine {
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

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  department: string;
  contactEmail: string | null;
  createdAt: string;
  runningVms: number;
  stoppedVms: number;
  terminatedVms: number;
  totalCpuAllocated: number;
  totalRamAllocatedGb: number;
  totalBillCost: number;
  totalRunningHours: number;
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

export interface VmEvent {
  id: string;
  vmId: string;
  vmName: string;
  tenantId: string;
  tenantName: string;
  eventType: string;
  hostId: string | null;
  fromHostId: string | null;
  toHostId: string | null;
  vcpuSnapshot: number;
  ramGbSnapshot: number;
  actorName: string | null;
  reason: string | null;
  occurredAt: string;
}

export interface MigrationEvent {
  id: string;
  vmId: string;
  vmName: string;
  tenantName: string;
  fromHostId: string;
  toHostId: string;
  initiatedByName: string | null;
  reason: string | null;
  migratedAt: string;
}

export interface ConsolidationPlan {
  moves: Array<{
    vmId: string;
    vmName: string;
    fromHostId: string;
    toHostId: string;
    vcpu: number;
    ramGb: number;
  }>;
  activeHostIds: string[];
  emptyHostIdsToPowerOff: string[];
  estimatedWattsSaved: number;
  migrationsExecuted?: number;
  hostsPoweredOff?: number;
  estimatedKwhSavedPerDay?: number;
}

export interface HeatmapPoint {
  recordedAt: string;
  cpuPercent: number;
  ramPercent: number;
  combinedPercent: number;
  runningVms: number;
}

export interface AutoscaleGroup {
  id: string;
  name: string;
  tenantId: string;
  tenantName: string;
  cpuThresholdPercent: number;
  templateVcpu: number;
  templateRamGb: number;
  templateOsImageId: string;
  enabled: boolean;
  memberCount: number;
  lastScaledAt: string | null;
  createdAt: string;
}

export interface HealthResponse {
  roll_no: string;
  problem: number;
  commit: string;
}

export type PageId =
  | 'overview'
  | 'vms'
  | 'hosts'
  | 'tenants'
  | 'billing'
  | 'monitoring'
  | 'events'
  | 'settings';
