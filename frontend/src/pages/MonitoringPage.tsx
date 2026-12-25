import React, { useEffect, useState } from 'react';
import { Activity, Loader2, PlayCircle, Plus, TrendingUp } from 'lucide-react';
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
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AutoscaleGroup, HeatmapPoint, Host, Tenant } from '../types';
import { Card, DARK_TOOLTIP_STYLE, formatDateTime, Modal } from '../components/ui';

function heatColor(pct: number): string {
  if (pct === 0) return 'bg-elevated text-muted/60 border-line';
  if (pct < 25) return 'bg-[#251D40] text-[#C4B5FD] border-[#382B61]';
  if (pct < 50) return 'bg-[#3B266D] text-[#DDD6FE] border-[#503491]';
  if (pct < 75) return 'bg-[#5B21B6] text-white border-[#7C3AED]';
  return 'bg-[#7C3AED] text-white border-[#A78BFA]';
}

export function MonitoringPage({
  hosts,
  tenants,
  onRefreshAll,
}: {
  hosts: Host[];
  tenants: Tenant[];
  onRefreshAll: () => Promise<void>;
}) {
  const { user, config } = useAuth();
  const toast = useToast();

  const [heatmap, setHeatmap] = useState<Record<string, HeatmapPoint[]>>({});
  const [groups, setGroups] = useState<AutoscaleGroup[]>([]);
  const [loadingBonus, setLoadingBonus] = useState(true);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [simulatedCpu, setSimulatedCpu] = useState(85);
  const [showCreateAsg, setShowCreateAsg] = useState(false);

  const [asgName, setAsgName] = useState('');
  const [asgTenantId, setAsgTenantId] = useState(tenants[0]?.id || '');
  const [asgThreshold, setAsgThreshold] = useState(75);
  const [asgVcpu, setAsgVcpu] = useState(2);
  const [asgRam, setAsgRam] = useState(4);
  const [asgOs, setAsgOs] = useState(config?.osImages[0]?.id || 'ubuntu-24.04-lts');
  const [creatingAsg, setCreatingAsg] = useState(false);

  async function loadBonusData() {
    setLoadingBonus(true);
    try {
      const [hmRes, asgRes] = await Promise.all([
        api.getHeatmap(12),
        api.getAutoscaleGroups(),
      ]);
      setHeatmap(hmRes.heatmap);
      setGroups(asgRes.groups);
    } catch {
      // handled gracefully
    } finally {
      setLoadingBonus(false);
    }
  }

  useEffect(() => {
    void loadBonusData();
  }, [hosts]);

  async function handleEvaluate(group: AutoscaleGroup) {
    setEvaluatingId(group.id);
    try {
      const res = await api.evaluateAutoscaleGroup(group.id, simulatedCpu);
      if (res.scaled && res.vm) {
        toast.push(
          'success',
          'Auto-scaling triggered',
          `Provisioned "${res.vm.name}" on ${res.vm.hostname} (observed CPU ${res.observedAvgCpuPercent}% > ${res.thresholdPercent}%).`
        );
        await onRefreshAll();
        await loadBonusData();
      } else {
        toast.push('info', 'No scaling needed', res.reason || 'Within threshold');
      }
    } catch (err) {
      toast.push(
        'error',
        'Auto-scale evaluation failed',
        err instanceof ApiError ? err.message : 'Unable to scale'
      );
    } finally {
      setEvaluatingId(null);
    }
  }

  async function handleCreateAsg(e: React.FormEvent) {
    e.preventDefault();
    setCreatingAsg(true);
    try {
      await api.createAutoscaleGroup({
        name: asgName.trim(),
        tenantId: user?.role === 'admin' ? asgTenantId || tenants[0]?.id : undefined,
        cpuThresholdPercent: Number(asgThreshold),
        templateVcpu: Number(asgVcpu),
        templateRamGb: Number(asgRam),
        templateOsImageId: asgOs,
      });
      toast.push('success', 'Auto-scaling group created');
      setShowCreateAsg(false);
      setAsgName('');
      await loadBonusData();
    } catch (err) {
      toast.push(
        'error',
        'Failed to create group',
        err instanceof ApiError ? err.message : 'Unable to create group'
      );
    } finally {
      setCreatingAsg(false);
    }
  }

  const barData = hosts.map((h) => ({
    name: h.id,
    'CPU Used (vCPU)': h.allocatedCpu,
    'CPU Free (vCPU)': h.status === 'active' ? h.freeCpu : 0,
    'RAM Used (GB)': h.allocatedRamGb,
    'RAM Free (GB)': h.status === 'active' ? h.freeRamGb : 0,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Monitoring
        </h2>
        <p className="text-xs text-muted mt-0.5">
          Compute telemetry, utilization heatmap over time, and elastic auto-scaling groups.
        </p>
      </div>

      {/* Live Capacity Breakdown Chart */}
      <Card className="p-4">
        <h3 className="text-sm font-semibold text-ink mb-0.5">
          Capacity Allocation (Used vs Free)
        </h3>
        <p className="text-xs text-muted mb-4">
          vCPU pool (24 max/host with 1.5× overcommit) and RAM pool (32 GB strict cap/host)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#29263A" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#9290A5', fontFamily: 'JetBrains Mono' }}
                axisLine={{ stroke: '#29263A' }}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: '#9290A5' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={DARK_TOOLTIP_STYLE} cursor={{ fill: '#1C1B2B', opacity: 0.6 }} />
              <Legend wrapperStyle={{ fontSize: 11, color: '#9290A5' }} />
              <Bar dataKey="CPU Used (vCPU)" stackId="cpu" fill="#7C3AED" maxBarSize={26} />
              <Bar dataKey="CPU Free (vCPU)" stackId="cpu" fill="#2A2442" radius={[3, 3, 0, 0]} maxBarSize={26} />
              <Bar dataKey="RAM Used (GB)" stackId="ram" fill="#A78BFA" maxBarSize={26} />
              <Bar dataKey="RAM Free (GB)" stackId="ram" fill="#232033" radius={[3, 3, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Sentry-inspired Utilization Heatmap */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-accent-soft" />
              <h3 className="text-sm font-semibold text-ink">
                Host Utilization Heatmap
              </h3>
              <span className="rounded border border-accent/30 bg-accent/15 px-1.5 py-0.5 text-[10px] font-mono text-accent-soft">
                bonus
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Time-series snapshots of combined CPU/RAM utilization per compute node
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted">
            <span>0%</span>
            <span className="h-3 w-3 rounded-sm border border-line bg-elevated" />
            <span className="h-3 w-3 rounded-sm border border-[#382B61] bg-[#251D40]" />
            <span className="h-3 w-3 rounded-sm border border-[#503491] bg-[#3B266D]" />
            <span className="h-3 w-3 rounded-sm border border-[#7C3AED] bg-[#5B21B6]" />
            <span className="h-3 w-3 rounded-sm border border-[#A78BFA] bg-[#7C3AED]" />
            <span>100%</span>
          </div>
        </div>

        {loadingBonus ? (
          <div className="py-8 text-center text-xs text-muted">
            Loading telemetry snapshots...
          </div>
        ) : (
          <div className="space-y-2 overflow-x-auto">
            {hosts.map((host) => {
              const points = heatmap[host.id] || [];
              return (
                <div key={host.id} className="flex items-center gap-3 min-w-[520px]">
                  <span className="w-20 text-xs font-mono font-medium text-ink/90 shrink-0">
                    {host.id}
                  </span>
                  <div className="flex-1 grid grid-cols-12 gap-1.5">
                    {Array.from({ length: 12 }).map((_, i) => {
                      const pt = points[i];
                      if (!pt) {
                        return (
                          <div
                            key={i}
                            className="h-8 rounded-sm bg-canvas border border-dashed border-line"
                            title="No snapshot"
                          />
                        );
                      }
                      return (
                        <div
                          key={i}
                          className={`h-8 rounded-sm border flex items-center justify-center text-[10px] font-mono font-medium tabular-nums transition-transform hover:scale-[1.04] ${heatColor(
                            pt.combinedPercent
                          )}`}
                          title={`${formatDateTime(pt.recordedAt)} · CPU ${pt.cpuPercent}% · RAM ${pt.ramPercent}% · ${pt.runningVms} VM(s)`}
                        >
                          {Math.round(pt.combinedPercent)}%
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Auto-Scaling Groups */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-accent-soft" />
              <h3 className="text-sm font-semibold text-ink">
                Auto-Scaling Groups
              </h3>
              <span className="rounded border border-accent/30 bg-accent/15 px-1.5 py-0.5 text-[10px] font-mono text-accent-soft">
                bonus
              </span>
            </div>
            <p className="text-xs text-muted mt-0.5">
              Automatically launches a new VM from the template when average CPU crosses the threshold.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-mono text-muted flex items-center gap-1.5">
              cpu%:
              <input
                type="number"
                min={0}
                max={100}
                value={simulatedCpu}
                onChange={(e) => setSimulatedCpu(Number(e.target.value))}
                className="w-16 rounded border border-line bg-canvas px-2 py-1 text-xs font-mono text-ink tabular-nums focus:border-accent focus:outline-none"
              />
            </label>
            <button onClick={() => setShowCreateAsg(true)} className="btn-primary">
              <Plus className="h-3.5 w-3.5" />
              New Group
            </button>
          </div>
        </div>

        {groups.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">
            No auto-scaling groups configured yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {groups.map((g) => (
              <div
                key={g.id}
                className="rounded-md border border-line bg-canvas p-3.5 flex flex-col justify-between gap-3 hover:border-[#3A3651] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-mono font-semibold text-ink">{g.name}</h4>
                    <span className="rounded border border-line bg-elevated px-2 py-0.5 text-[10px] font-mono text-accent-soft tabular-nums">
                      &gt; {g.cpuThresholdPercent}% CPU
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-1.5">
                    {g.tenantName} ·{' '}
                    <span className="font-mono text-ink/80">
                      {g.templateVcpu}v / {g.templateRamGb}G
                    </span>{' '}
                    ({g.templateOsImageId})
                  </p>
                  <p className="text-[11px] font-mono text-muted mt-1">
                    members: <strong className="text-ink">{g.memberCount}</strong>
                    {g.lastScaledAt && ` · last: ${formatDateTime(g.lastScaledAt)}`}
                  </p>
                </div>

                <button
                  disabled={evaluatingId === g.id}
                  onClick={() => handleEvaluate(g)}
                  className="btn-secondary w-full"
                >
                  {evaluatingId === g.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlayCircle className="h-3.5 w-3.5 text-accent-soft" />
                  )}
                  Evaluate Threshold ({simulatedCpu}% CPU)
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={showCreateAsg}
        onClose={() => setShowCreateAsg(false)}
        title="Create Auto-Scaling Group"
        description="Defines a CPU threshold policy and VM template for elastic scale-out."
      >
        <form onSubmit={handleCreateAsg} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-muted mb-1.5">Group Name</label>
            <input
              type="text"
              required
              value={asgName}
              onChange={(e) => setAsgName(e.target.value)}
              placeholder="e.g. exam-portal-asg"
              className="infra-input font-mono"
            />
          </div>
          {user?.role === 'admin' && (
            <div>
              <label className="block font-medium text-muted mb-1.5">Tenant</label>
              <select
                value={asgTenantId || tenants[0]?.id || ''}
                onChange={(e) => setAsgTenantId(e.target.value)}
                className="infra-select w-full"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block font-medium text-muted mb-1.5">CPU %</label>
              <input
                type="number"
                min={10}
                max={100}
                value={asgThreshold}
                onChange={(e) => setAsgThreshold(Number(e.target.value))}
                className="infra-input font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-muted mb-1.5">vCPU</label>
              <input
                type="number"
                min={1}
                max={config?.virtualCpuPerHost ?? 24}
                value={asgVcpu}
                onChange={(e) => setAsgVcpu(Number(e.target.value))}
                className="infra-input font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-muted mb-1.5">RAM GB</label>
              <input
                type="number"
                min={1}
                max={config?.virtualRamPerHostGb ?? 32}
                value={asgRam}
                onChange={(e) => setAsgRam(Number(e.target.value))}
                className="infra-input font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-muted mb-1.5">OS Template</label>
            <select
              value={asgOs}
              onChange={(e) => setAsgOs(e.target.value)}
              className="infra-select w-full"
            >
              {(config?.osImages || []).map((img) => (
                <option key={img.id} value={img.id}>
                  {img.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateAsg(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={creatingAsg} className="btn-primary">
              {creatingAsg && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Group
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
