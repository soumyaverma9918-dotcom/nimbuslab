import { useState } from 'react';
import { HardDrive, Loader2, Power, Zap } from 'lucide-react';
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
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Compute Hosts
          </h2>
          <p className="text-xs font-mono text-muted mt-0.5 tabular-nums">
            {config?.physicalCpuPerHost ?? 16} cores → {config?.virtualCpuPerHost ?? 24} vCPU (
            {config?.cpuOvercommitRatio ?? 1.5}×) · {config?.physicalRamPerHostGb ?? 32} GB RAM
            strict cap per node
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            onClick={openConsolidationPreview}
            disabled={loadingPlan}
            className="btn-secondary"
          >
            {loadingPlan ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-amber-400" />
            )}
            Consolidate Nodes
          </button>
        )}
      </div>

      {/* Energy savings banner */}
      {summary && summary.poweredOffHosts > 0 && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-200">
          <Zap className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            <strong className="font-semibold text-emerald-100">
              {summary.poweredOffHosts} host(s) powered off
            </strong>{' '}
            for energy savings — estimated{' '}
            <strong className="font-mono text-emerald-100">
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
      )}

      {/* Host cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {hosts.map((host) => (
          <Card key={host.id} className="p-5 space-y-4 hover:border-[#3A3651]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                    host.status === 'active'
                      ? 'border-accent/35 bg-accent/15 text-accent-soft'
                      : 'border-line bg-elevated text-muted'
                  }`}
                >
                  <HardDrive className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-mono font-semibold text-ink">
                      {host.hostname}
                    </h3>
                    <StatusBadge status={host.status} />
                  </div>
                  <p className="text-[11px] font-mono text-muted mt-0.5">
                    {host.id} · {host.rack} · {host.zone}
                  </p>
                </div>
              </div>

              {user?.role === 'admin' && (
                <button
                  disabled={busyHostId === host.id}
                  onClick={() => toggleHostPower(host)}
                  className="btn-secondary text-[11px] px-2.5 py-1.5"
                >
                  {busyHostId === host.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Power className="h-3.5 w-3.5 text-muted" />
                  )}
                  {host.status === 'active' ? 'Power Off' : 'Power On'}
                </button>
              )}
            </div>

            {/* Hardware specs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-md border border-line bg-canvas p-3 text-xs">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Physical CPU</p>
                <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {host.physicalCpu}c
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Virtual CPU</p>
                <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {host.virtualCpuCapacity} vCPU
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Physical RAM</p>
                <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {host.physicalRamGb} GB
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted">Instances</p>
                <p className="font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {host.runningVmCount}R / {host.stoppedVmCount}S
                </p>
              </div>
            </div>

            {/* Utilization */}
            <div className="space-y-3">
              <UtilizationBar
                label="CPU Pool (1.5× overcommit)"
                used={host.allocatedCpu}
                total={host.virtualCpuCapacity}
                unit="vCPU"
                percent={host.cpuUtilizationPercent}
                colorClass="bg-accent"
              />
              <UtilizationBar
                label="Memory (physical cap)"
                used={host.allocatedRamGb}
                total={host.virtualRamCapacityGb}
                unit="GB"
                percent={host.ramUtilizationPercent}
                colorClass="bg-accent-soft"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-line text-[11px] font-mono text-muted tabular-nums">
              <span>
                free: <strong className="text-ink">{host.freeCpu} vCPU</strong> ·{' '}
                <strong className="text-ink">{host.freeRamGb} GB</strong>
              </span>
              <span>
                avg: <strong className="text-ink">{host.utilizationPercent}%</strong>
              </span>
            </div>
          </Card>
        ))}
      </div>

      {/* Consolidation Modal */}
      <Modal
        open={!!plan}
        onClose={() => setPlan(null)}
        title="Host Consolidation Plan"
        description="First-Fit Decreasing bin-packing moves running VMs onto the fewest nodes and powers off empty hosts."
      >
        {plan && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-md border border-line bg-canvas p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-muted">Migrations</p>
                <p className="text-lg font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {plan.moves.length}
                </p>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-muted">Power Off</p>
                <p className="text-lg font-mono font-semibold text-ink tabular-nums mt-0.5">
                  {plan.emptyHostIdsToPowerOff.length}
                </p>
              </div>
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-emerald-300">
                  Saved
                </p>
                <p className="text-lg font-mono font-semibold text-emerald-200 tabular-nums mt-0.5">
                  {plan.estimatedWattsSaved} W
                </p>
              </div>
            </div>

            {plan.moves.length > 0 ? (
              <div className="border border-line rounded-md divide-y divide-line bg-canvas">
                {plan.moves.map((m) => (
                  <div
                    key={m.vmId}
                    className="px-3 py-2 flex items-center justify-between font-mono text-[11px]"
                  >
                    <span className="font-semibold text-ink">{m.vmName}</span>
                    <span className="text-muted">
                      {m.fromHostId} → <span className="text-accent-soft">{m.toHostId}</span>{' '}
                      ({m.vcpu}v/{m.ramGb}G)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted">
                No migrations required — workloads are already tightly packed.
              </p>
            )}

            <p className="text-muted font-mono text-[11px]">
              active: <strong className="text-ink">{plan.activeHostIds.join(', ')}</strong>
              {plan.emptyHostIdsToPowerOff.length > 0 && (
                <>
                  {' '}
                  · power_off:{' '}
                  <strong className="text-ink">{plan.emptyHostIdsToPowerOff.join(', ')}</strong>
                </>
              )}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPlan(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={executeConsolidation}
                disabled={applyingPlan}
                className="btn-primary"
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
