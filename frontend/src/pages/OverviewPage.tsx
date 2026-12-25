import {
  Activity,
  Cpu,
  HardDrive,
  MemoryStick,
  Plus,
  Server,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import {
  Host,
  HostsSummary,
  PageId,
  VirtualMachine,
  VmEvent,
} from '../types';
import {
  Card,
  formatDateTime,
  MetricCard,
  StatusBadge,
  UtilizationBar,
} from '../components/ui';

export function OverviewPage({
  hosts,
  summary,
  vms,
  events,
  onNavigate,
  onOpenCreateVm,
}: {
  hosts: Host[];
  summary: HostsSummary | null;
  vms: VirtualMachine[];
  events: VmEvent[];
  onNavigate: (page: PageId) => void;
  onOpenCreateVm: () => void;
}) {
  const { config, user } = useAuth();

  const runningVms = vms.filter((v) => v.state === 'running').length;
  const stoppedVms = vms.filter((v) => v.state === 'stopped').length;

  const chartData = hosts.map((h) => ({
    name: h.id.toUpperCase(),
    'CPU %': h.cpuUtilizationPercent,
    'RAM %': h.ramUtilizationPercent,
  }));

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Cluster Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.role === 'admin'
              ? 'Full visibility across all 4 hypervisor hosts and tenants.'
              : `Scoped view for tenant "${user?.tenantName}".`}
          </p>
        </div>
        <button
          onClick={onOpenCreateVm}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          New Virtual Machine
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Active Physical Hosts"
          value={`${summary?.activeHosts ?? 0} / ${summary?.totalHosts ?? config?.physicalHostCount ?? 4}`}
          subtitle={`${summary?.poweredOffHosts ?? 0} powered off`}
          icon={<Server className="h-4 w-4" />}
        />
        <MetricCard
          label="Virtual CPU Pool (1.5×)"
          value={`${summary?.totalAllocatedCpu ?? 0} / ${summary?.totalVirtualCpu ?? 96} vCPU`}
          subtitle={`${summary?.totalPhysicalCpu ?? 64} physical cores`}
          icon={<Cpu className="h-4 w-4" />}
        />
        <MetricCard
          label="Memory Pool (No Overcommit)"
          value={`${summary?.totalAllocatedRamGb ?? 0} / ${summary?.totalRamGb ?? 128} GB`}
          subtitle={`${summary?.totalFreeRamGb ?? 128} GB free on active hosts`}
          icon={<MemoryStick className="h-4 w-4" />}
        />
        <MetricCard
          label="Virtual Machines"
          value={runningVms}
          subtitle={`${stoppedVms} stopped · ${vms.length} total visible`}
          icon={<Activity className="h-4 w-4" />}
        />
      </div>

      {/* Chart + Host Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card className="p-4 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Host Resource Utilization
              </h3>
              <p className="text-xs text-slate-500">
                Live vCPU vs RAM allocation percentage per node
              </p>
            </div>
            <button
              onClick={() => onNavigate('monitoring')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Monitoring →
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #E2E8F0',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="CPU %" fill="#2563EB" radius={[3, 3, 0, 0]} maxBarSize={32} />
                <Bar dataKey="RAM %" fill="#64748B" radius={[3, 3, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Lifecycle Events
            </h3>
            <button
              onClick={() => onNavigate('events')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View all →
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {events.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No lifecycle events recorded yet. Create a VM to begin.
              </p>
            ) : (
              events.slice(0, 6).map((evt) => (
                <div key={evt.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={evt.eventType} />
                      <span className="text-xs font-medium text-slate-900 truncate">
                        {evt.vmName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 truncate">
                      {evt.reason || `${evt.vcpuSnapshot} vCPU / ${evt.ramGbSnapshot} GB RAM`}
                    </p>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                    {formatDateTime(evt.occurredAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Host summary strip */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Physical Host Nodes</h3>
          <button
            onClick={() => onNavigate('hosts')}
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            Manage hosts →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {hosts.map((host) => (
            <Card key={host.id} className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <HardDrive className="h-4 w-4 text-slate-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {host.id}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{host.hostname}</p>
                  </div>
                </div>
                <StatusBadge status={host.status} />
              </div>

              <div className="space-y-2">
                <UtilizationBar
                  label="vCPU"
                  used={host.allocatedCpu}
                  total={host.virtualCpuCapacity}
                  unit="vCPU"
                  percent={host.cpuUtilizationPercent}
                />
                <UtilizationBar
                  label="RAM"
                  used={host.allocatedRamGb}
                  total={host.virtualRamCapacityGb}
                  unit="GB"
                  percent={host.ramUtilizationPercent}
                  colorClass="bg-slate-700"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>{host.runningVmCount} running VM(s)</span>
                <span className="tabular-nums">{host.utilizationPercent}% avg</span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
