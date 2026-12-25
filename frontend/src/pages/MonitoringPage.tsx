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
import { Card, formatDateTime, Modal } from '../components/ui';

function heatColor(pct: number): string {
  if (pct === 0) return 'bg-slate-100 text-slate-400';
  if (pct < 25) return 'bg-blue-100 text-blue-800';
  if (pct < 50) return 'bg-blue-200 text-blue-900';
  if (pct < 75) return 'bg-blue-500 text-white';
  return 'bg-blue-700 text-white';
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
        <h2 className="text-lg font-semibold text-slate-900">
          Monitoring, Heatmap & Elasticity
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Live host telemetry, utilization heatmap over time (bonus), and auto-scaling groups (bonus).
        </p>
      </div>

      {/* Live Capacity Breakdown Chart */}
      <Card className="p-4">
        <h3 className="text-sm font-semibold text-slate-900 mb-1">
          Host Capacity Breakdown (Used vs Free)
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          vCPU pool (24 max/host with 1.5× overcommit) and RAM pool (32 GB strict cap/host)
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#fff',
                  border: '1px solid #E2E8F0',
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="CPU Used (vCPU)" stackId="cpu" fill="#2563EB" maxBarSize={28} />
              <Bar dataKey="CPU Free (vCPU)" stackId="cpu" fill="#DBEAFE" radius={[3, 3, 0, 0]} maxBarSize={28} />
              <Bar dataKey="RAM Used (GB)" stackId="ram" fill="#334155" maxBarSize={28} />
              <Bar dataKey="RAM Free (GB)" stackId="ram" fill="#E2E8F0" radius={[3, 3, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Bonus: Host Utilization Heatmap */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Host Utilization Heatmap Over Time
              </h3>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                Bonus
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Recent combined CPU/RAM utilization snapshots recorded on every cluster event
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <span>0%</span>
            <span className="h-3 w-3 rounded bg-slate-100 border border-slate-200" />
            <span className="h-3 w-3 rounded bg-blue-100" />
            <span className="h-3 w-3 rounded bg-blue-200" />
            <span className="h-3 w-3 rounded bg-blue-500" />
            <span className="h-3 w-3 rounded bg-blue-700" />
            <span>100%</span>
          </div>
        </div>

        {loadingBonus ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Loading heatmap snapshots...
          </div>
        ) : (
          <div className="space-y-2 overflow-x-auto">
            {hosts.map((host) => {
              const points = heatmap[host.id] || [];
              return (
                <div key={host.id} className="flex items-center gap-3 min-w-[500px]">
                  <span className="w-20 text-xs font-mono font-medium text-slate-700 shrink-0">
                    {host.id}
                  </span>
                  <div className="flex-1 grid grid-cols-12 gap-1.5">
                    {Array.from({ length: 12 }).map((_, i) => {
                      const pt = points[i];
                      if (!pt) {
                        return (
                          <div
                            key={i}
                            className="h-8 rounded bg-slate-50 border border-dashed border-slate-200"
                            title="No snapshot"
                          />
                        );
                      }
                      return (
                        <div
                          key={i}
                          className={`h-8 rounded flex items-center justify-center text-[10px] font-medium tabular-nums transition-colors ${heatColor(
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

      {/* Bonus: Auto-Scaling Groups */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Auto-Scaling Groups (Elasticity)
              </h3>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                Bonus
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              When average CPU exceeds the threshold, launches a new VM from the template automatically.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] text-slate-600 flex items-center gap-1.5">
              Test CPU %:
              <input
                type="number"
                min={0}
                max={100}
                value={simulatedCpu}
                onChange={(e) => setSimulatedCpu(Number(e.target.value))}
                className="w-16 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
              />
            </label>
            <button
              onClick={() => setShowCreateAsg(true)}
              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New Group
            </button>
          </div>
        </div>

        {groups.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No auto-scaling groups configured yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {groups.map((g) => (
              <div
                key={g.id}
                className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{g.name}</h4>
                    <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 tabular-nums">
                      Threshold &gt; {g.cpuThresholdPercent}% CPU
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Tenant: {g.tenantName} · Template: {g.templateVcpu} vCPU /{' '}
                    {g.templateRamGb} GB RAM ({g.templateOsImageId})
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Scaled VMs: <strong>{g.memberCount}</strong>
                    {g.lastScaledAt && ` · Last scaled ${formatDateTime(g.lastScaledAt)}`}
                  </p>
                </div>

                <button
                  disabled={evaluatingId === g.id}
                  onClick={() => handleEvaluate(g)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  {evaluatingId === g.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlayCircle className="h-3.5 w-3.5 text-blue-600" />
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
        description="Defines a threshold policy and VM template for elastic scale-out."
      >
        <form onSubmit={handleCreateAsg} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Group Name</label>
            <input
              type="text"
              required
              value={asgName}
              onChange={(e) => setAsgName(e.target.value)}
              placeholder="e.g. exam-portal-asg"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {user?.role === 'admin' && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tenant</label>
              <select
                value={asgTenantId || tenants[0]?.id || ''}
                onChange={(e) => setAsgTenantId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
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
              <label className="block font-medium text-slate-700 mb-1">CPU % Limit</label>
              <input
                type="number"
                min={10}
                max={100}
                value={asgThreshold}
                onChange={(e) => setAsgThreshold(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">vCPU</label>
              <input
                type="number"
                min={1}
                max={config?.virtualCpuPerHost ?? 24}
                value={asgVcpu}
                onChange={(e) => setAsgVcpu(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">RAM (GB)</label>
              <input
                type="number"
                min={1}
                max={config?.virtualRamPerHostGb ?? 32}
                value={asgRam}
                onChange={(e) => setAsgRam(Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">OS Template</label>
            <select
              value={asgOs}
              onChange={(e) => setAsgOs(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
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
              className="rounded-md border border-slate-200 px-3 py-2 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingAsg}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {creatingAsg && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Group
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
