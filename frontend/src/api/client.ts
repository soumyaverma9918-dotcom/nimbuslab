import {
  AutoscaleGroup,
  ConsolidationPlan,
  HealthResponse,
  HeatmapPoint,
  Host,
  HostState,
  HostsSummary,
  MigrationEvent,
  PlacementPolicy,
  SystemConfig,
  Tenant,
  TenantBillReport,
  UserProfile,
  VirtualMachine,
  VmEvent,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'nimbuslab_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  detail?: string;

  constructor(status: number, message: string, detail?: string) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error || `Request failed (${res.status})`,
      data.detail
    );
  }
  return data as T;
}

export const api = {
  // Health & Config
  getHealth: () => request<HealthResponse>('/health'),
  getConfig: () => request<SystemConfig>('/api/config'),
  updatePlacementPolicy: (placementPolicy: PlacementPolicy) =>
    request<SystemConfig>('/api/config', {
      method: 'PATCH',
      body: JSON.stringify({ placementPolicy }),
    }),

  // Auth
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    tenantName: string;
    department: string;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ user: UserProfile }>('/api/auth/me'),

  // Hosts
  getHosts: () => request<{ hosts: Host[]; summary: HostsSummary }>('/api/hosts'),
  updateHostStatus: (hostId: string, status: HostState) =>
    request<{ host: Host }>(`/api/hosts/${hostId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // Virtual Machines
  getVms: (filters?: { state?: string; hostId?: string; tenantId?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.state) params.set('state', filters.state);
    if (filters?.hostId) params.set('hostId', filters.hostId);
    if (filters?.tenantId) params.set('tenantId', filters.tenantId);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return request<{ vms: VirtualMachine[] }>(`/api/vms${qs ? `?${qs}` : ''}`);
  },
  createVm: (payload: {
    name: string;
    tenantId?: string;
    vcpu: number;
    ramGb: number;
    osImageId: string;
  }) =>
    request<{ vm: VirtualMachine; placement: { policyUsed: PlacementPolicy; selectedHostname: string } }>(
      '/api/vms',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  vmAction: (
    vmId: string,
    payload: {
      action: 'start' | 'stop' | 'terminate' | 'migrate';
      targetHostId?: string;
      reason?: string;
    }
  ) =>
    request<{ vm: VirtualMachine; action: string }>(`/api/vms/${vmId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Tenants & Billing
  getTenants: () => request<{ tenants: Tenant[] }>('/api/tenants'),
  createTenant: (payload: { name: string; department: string; contactEmail?: string }) =>
    request<{ tenant: Tenant }>('/api/tenants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTenantBill: (tenantId: string) =>
    request<{ tenant: { id: string; name: string; department: string }; bill: TenantBillReport }>(
      `/api/tenants/${tenantId}/bill`
    ),

  // Events & Migrations
  getEvents: (eventType?: string) =>
    request<{ events: VmEvent[] }>(
      `/api/events${eventType ? `?eventType=${encodeURIComponent(eventType)}` : ''}`
    ),
  getMigrations: () => request<{ migrations: MigrationEvent[] }>('/api/events/migrations'),

  // Bonus Features
  previewConsolidation: () =>
    request<{ plan: ConsolidationPlan }>('/api/bonus/consolidation/preview'),
  applyConsolidation: () =>
    request<{ result: ConsolidationPlan }>('/api/bonus/consolidation/apply', {
      method: 'POST',
    }),
  getHeatmap: (limit = 14) =>
    request<{ heatmap: Record<string, HeatmapPoint[]> }>(`/api/bonus/heatmap?limit=${limit}`),
  getAutoscaleGroups: () => request<{ groups: AutoscaleGroup[] }>('/api/bonus/autoscale-groups'),
  createAutoscaleGroup: (payload: {
    name: string;
    tenantId?: string;
    cpuThresholdPercent: number;
    templateVcpu: number;
    templateRamGb: number;
    templateOsImageId: string;
  }) =>
    request<{ group: AutoscaleGroup }>('/api/bonus/autoscale-groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  evaluateAutoscaleGroup: (groupId: string, observedAvgCpuPercent?: number) =>
    request<{
      scaled: boolean;
      observedAvgCpuPercent?: number;
      thresholdPercent?: number;
      reason?: string;
      vm?: VirtualMachine;
    }>(`/api/bonus/autoscale-groups/${groupId}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(
        observedAvgCpuPercent !== undefined ? { observedAvgCpuPercent } : {}
      ),
    }),
};
