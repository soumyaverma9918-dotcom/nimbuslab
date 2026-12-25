import {
  Activity,
  ArrowUpRight,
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
  DARK_TOOLTIP_STYLE,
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
    name: h.id,
    'CPU %': h.cpuUtilizationPercent,
    'RAM %': h.ramUtilizationPercent,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Cluster Overview
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {user?.role === 'admin'
              ? 'Real-time capacity and workload telemetry across all 4 physical nodes.'
              : `Scoped compute view for tenant "${user?.tenantName}".`}
          </p>
        </div>
        <button onClick={onOpenCreateVm} className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          Deploy VM
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          label="Active Hosts"
          value={`${summary?.activeHosts ?? 0} / ${summary?.totalHosts ?? config?.physicalHostCount ?? 4}`}
          subtitle={`${summary?.poweredOffHosts ?? 0} powered off`}
          icon={<Server className="h-4 w-4" />}
        />
        <MetricCard
          label="vCPU Pool (1.5×)"
          value={`${summary?.totalAllocatedCpu ?? 0} / ${summary?.totalVirtualCpu ?? 96}`}
          subtitle={`${summary?.totalPhysicalCpu ?? 64} physical cores allocated`}
          icon={<Cpu className="h-4 w-4" />}
        />
        <MetricCard
          label="Memory Pool"
          value={`${summary?.totalAllocatedRamGb ?? 0} / ${summary?.totalRamGb ?? 128} GB`}
          subtitle={`${summary?.totalFreeRamGb ?? 128} GB free · no overcommit`}
          icon={<MemoryStick className="h-4 w-4" />}
        />
        <MetricCard
          label="Running VMs"
          value={runningVms}
          subtitle={`${stoppedVms} stopped · ${vms.length} total visible`}
          icon={<Activity className="h-4 w-4" />}
          accentValue={runningVms > 0}
        />
      </div>

      {/* Main Chart + Event Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card className="p-4 lg:col-span-3">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Host Resource Utilization
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Live vCPU vs RAM allocation percentage by compute node
              </p>
            </div>
            <button
              onClick={() => onNavigate('monitoring')}
              className="btn-ghost text-accent-soft hover:text-accent-soft"
            >
              Monitoring
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#29263A" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#9290A5', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#29263A' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 11, fill: '#9290A5' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={DARK_TOOLTIP_STYLE} cursor={{ fill: '#1C1B2B', opacity: 0.6 }} />
                <Legend wrapperStyle={{ fontSize: 11, color: '#9290A5' }} />
                <Bar dataKey="CPU %" fill="#7C3AED" radius={[3, 3, 0, 0]} maxBarSize={30} />
                <Bar dataKey="RAM %" fill="#A78BFA" opacity={0.55} radius={[3, 3, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-ink">Recent Activity</h3>
            <button
              onClick={() => onNavigate('events')}
              className="btn-ghost text-accent-soft hover:text-accent-soft"
            >
              Logs
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-line max-h-64 overflow-y-auto -mx-4 px-4">
            {events.length === 0 ? (
              <p className="text-xs text-muted py-12 text-center">
                No events recorded yet. Deploy a VM to start streaming telemetry.
              </p>
            ) : (
              events.slice(0, 7).map((evt) => (
                <div
                  key={evt.id}
                  className="py-2.5 flex items-start justify-between gap-2.5 hover:bg-elevated/30 -mx-2 px-2 rounded transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={evt.eventType} />
                      <span className="text-xs font-mono font-medium text-ink truncate">
                        {evt.vmName}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted mt-1 truncate">
                      {evt.reason || `${evt.vcpuSnapshot} vCPU / ${evt.ramGbSnapshot} GB RAM`}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-muted/80 shrink-0 tabular-nums mt-0.5">
                    {formatDateTime(evt.occurredAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Compute Nodes Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-ink">Compute Hosts</h3>
          <button
            onClick={() => onNavigate('hosts')}
            className="btn-ghost text-accent-soft hover:text-accent-soft"
          >
            Manage nodes
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {hosts.map((host) => (
            <Card key={host.id} className="p-4 space-y-3.5 hover:border-[#3A3651]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-md border border-line bg-elevated flex items-center justify-center shrink-0">
                    <HardDrive className="h-4 w-4 text-accent-soft" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-ink truncate">
                      {host.id}
                    </p>
                    <p className="text-[10px] font-mono text-muted truncate">
                      {host.rack} · {host.zone}
                    </p>
                  </div>
                </div>
                <StatusBadge status={host.status} />
              </div>

              <div className="space-y-2.5">
                <UtilizationBar
                  label="vCPU"
                  used={host.allocatedCpu}
                  total={host.virtualCpuCapacity}
                  unit="v"
                  percent={host.cpuUtilizationPercent}
                  colorClass="bg-accent"
                />
                <UtilizationBar
                  label="RAM"
                  used={host.allocatedRamGb}
                  total={host.virtualRamCapacityGb}
                  unit="G"
                  percent={host.ramUtilizationPercent}
                  colorClass="bg-accent-soft"
                />
              </div>

              <div className="pt-2.5 border-t border-line flex items-center justify-between text-[11px] font-mono text-muted tabular-nums">
                <span>{host.runningVmCount} active VM</span>
                <span className="text-ink/80">{host.utilizationPercent}% avg</span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
