import { useState } from 'react';
import {
  HardDrive,
  Loader2,
  Power,
  Zap,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConsolidationPlan, Host, HostsSummary } from '../types';
import { Card, Modal, StatusBadge, UtilizationBar } from '../components/ui';

export function HostsPage({
  hosts,
  summary,
  onRefresh,
}: {
  hosts: Host[];
  summary: HostsSummary | null;
  onRefresh: () => Promise<void>;
}) {
  const { user, config } = useAuth();
  const toast = useToast();

  const [busyHostId, setBusyHostId] = useState<string | null>(null);
  const [plan, setPlan] = useState<ConsolidationPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [applyingPlan, setApplyingPlan] = useState(false);

  async function toggleHostPower(host: Host) {
    const nextStatus = host.status === 'active' ? 'powered_off' : 'active';
    setBusyHostId(host.id);
    try {
      await api.updateHostStatus(host.id, nextStatus);
      toast.push(
        'success',
        `${host.hostname} ${nextStatus === 'active' ? 'powered on' : 'powered off'}`
      );
      await onRefresh();
    } catch (err) {
      toast.push(
        'error',
        'Host power change rejected',
        err instanceof ApiError ? err.message : 'Unable to update host state'
      );
    } finally {
      setBusyHostId(null);
    }
  }

  async function openConsolidationPreview() {
    setLoadingPlan(true);
    try {
      const res = await api.previewConsolidation();
      setPlan(res.plan);
    } catch (err) {
      toast.push(
        'error',
        'Consolidation preview failed',
        err instanceof ApiError ? err.message : 'Unable to calculate consolidation plan'
      );
    } finally {
      setLoadingPlan(false);
    }
  }

  async function executeConsolidation() {
    setApplyingPlan(true);
    try {
      const { result } = await api.applyConsolidation();
      toast.push(
        'success',
        'Cluster consolidated',
        `Moved ${result.migrationsExecuted ?? 0} VM(s), powered off ${result.hostsPoweredOff ?? 0} empty host(s), saving ~${result.estimatedWattsSaved} W.`
      );
      setPlan(null);
      await onRefresh();
    } catch (err) {
      toast.push(
        'error',
        'Consolidation failed',
        err instanceof ApiError ? err.message : 'Unable to apply consolidation'
      );
    } finally {
      setApplyingPlan(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Physical Hosts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Each host: {config?.physicalCpuPerHost ?? 16} physical cores →{' '}
            {config?.virtualCpuPerHost ?? 24} vCPU ({config?.cpuOvercommitRatio ?? 1.5}×) ·{' '}
            {config?.physicalRamPerHostGb ?? 32} GB RAM (no RAM overcommit)
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            onClick={openConsolidationPreview}
            disabled={loadingPlan}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingPlan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-amber-500" />
            )}
            Consolidate Hosts
          </button>
        )}
      </div>

      {/* Powered-off energy banner */}
      {summary && summary.poweredOffHosts > 0 && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              <strong>{summary.poweredOffHosts} host(s) powered off</strong> for energy savings — estimated{' '}
              <strong>
                {summary.poweredOffHosts * (config?.estimatedIdleHostWatts ?? 120)} W
              </strong>{' '}
              saved (
              {(
                (summary.poweredOffHosts * (config?.estimatedIdleHostWatts ?? 120) * 24) /
                1000
              ).toFixed(2)}{' '}
              kWh/day).
            </span>
          </div>
        </div>
      )}

      {/* 4 Physical Host cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {hosts.map((host) => (
          <Card key={host.id} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border ${
                    host.status === 'active'
                      ? 'border-blue-100 bg-blue-50 text-blue-600'
                      : 'border-slate-200 bg-slate-100 text-slate-400'
                  }`}
                >
                  <HardDrive className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {host.hostname}
                    </h3>
                    <StatusBadge status={host.status} />
                  </div>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">
                    {host.id} · {host.rack} · {host.zone}
                  </p>
                </div>
              </div>

              {user?.role === 'admin' && (
                <button
                  disabled={busyHostId === host.id}
                  onClick={() => toggleHostPower(host)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {busyHostId === host.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )}
                  {host.status === 'active' ? 'Power Off' : 'Power On'}
                </button>
              )}
            </div>

            {/* Capacity grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-slate-100 bg-slate-50/70 p-3 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500">
                  Physical CPU
                </p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {host.physicalCpu} cores
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500">
                  Virtual CPU
                </p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {host.virtualCpuCapacity} vCPU
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500">
                  Physical RAM
                </p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {host.physicalRamGb} GB
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-slate-500">
                  Hosted VMs
                </p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">
                  {host.runningVmCount} run / {host.stoppedVmCount} stop
                </p>
              </div>
            </div>

            {/* Utilization bars */}
            <div className="space-y-3">
              <UtilizationBar
                label="CPU Allocation (overcommitted pool)"
                used={host.allocatedCpu}
                total={host.virtualCpuCapacity}
                unit="vCPU"
                percent={host.cpuUtilizationPercent}
              />
              <UtilizationBar
                label="RAM Allocation (strict physical cap)"
                used={host.allocatedRamGb}
                total={host.virtualRamCapacityGb}
                unit="GB"
                percent={host.ramUtilizationPercent}
                colorClass="bg-slate-700"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600 tabular-nums">
              <span>
                Free: <strong>{host.freeCpu} vCPU</strong> ·{' '}
                <strong>{host.freeRamGb} GB RAM</strong>
              </span>
              <span>
                Utilization: <strong>{host.utilizationPercent}%</strong>
              </span>
            </div>
          </Card>
        ))}
      </div>

      {/* Consolidation Preview Modal (Bonus Feature) */}
      <Modal
        open={!!plan}
        onClose={() => setPlan(null)}
        title="Host Consolidation Plan (Bonus)"
        description="First-Fit Decreasing bin-packing moves running VMs onto the fewest hosts and powers off empty nodes."
      >
        {plan && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[10px] uppercase text-slate-500">Migrations</p>
                <p className="text-lg font-semibold text-slate-900 tabular-nums">
                  {plan.moves.length}
                </p>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-3 text-center">
                <p className="text-[10px] uppercase text-slate-500">Power Off</p>
                <p className="text-lg font-semibold text-slate-900 tabular-nums">
                  {plan.emptyHostIdsToPowerOff.length}
                </p>
              </div>
              <div className="rounded border border-emerald-200 bg-emerald-50 p-3 text-center">
                <p className="text-[10px] uppercase text-emerald-700">Energy Saved</p>
                <p className="text-lg font-semibold text-emerald-800 tabular-nums">
                  {plan.estimatedWattsSaved} W
                </p>
              </div>
            </div>

            {plan.moves.length > 0 ? (
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                {plan.moves.map((m) => (
                  <div key={m.vmId} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-900">{m.vmName}</span>
                    <span className="font-mono text-slate-600">
                      {m.fromHostId} → {m.toHostId} ({m.vcpu}v/{m.ramGb}G)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-600">
                No VM migrations are required — workloads are already tightly packed.
              </p>
            )}

            <p className="text-slate-500">
              Hosts staying active: <strong>{plan.activeHostIds.join(', ')}</strong>
              {plan.emptyHostIdsToPowerOff.length > 0 && (
                <>
                  {' '}
                  · Hosts to power off:{' '}
                  <strong>{plan.emptyHostIdsToPowerOff.join(', ')}</strong>
                </>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPlan(null)}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={executeConsolidation}
                disabled={applyingPlan}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {applyingPlan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Apply Consolidation
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
