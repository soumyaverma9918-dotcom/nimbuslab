import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Cpu,
  Play,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Host, Tenant, VirtualMachine } from '../types';
import { Card, EmptyState, formatDateTime, StatusBadge } from '../components/ui';
import { ConfirmModal, MigrateVmModal } from '../components/VmModals';

export function VmsPage({
  vms,
  hosts,
  tenants,
  onRefresh,
  onOpenCreateVm,
}: {
  vms: VirtualMachine[];
  hosts: Host[];
  tenants: Tenant[];
  onRefresh: () => Promise<void>;
  onOpenCreateVm: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [hostFilter, setHostFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [migratingVm, setMigratingVm] = useState<VirtualMachine | null>(null);
  const [terminateTarget, setTerminateTarget] = useState<VirtualMachine | null>(null);

  const filtered = useMemo(() => {
    return vms.filter((vm) => {
      if (stateFilter !== 'all' && vm.state !== stateFilter) return false;
      if (hostFilter !== 'all' && vm.hostId !== hostFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !vm.name.toLowerCase().includes(q) &&
          !vm.tenantName.toLowerCase().includes(q) &&
          !vm.hostname.toLowerCase().includes(q) &&
          !vm.osImageName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [vms, stateFilter, hostFilter, search]);

  async function runAction(vm: VirtualMachine, action: 'start' | 'stop' | 'terminate') {
    setBusyId(vm.id);
    try {
      await api.vmAction(vm.id, { action });
      const label =
        action === 'start'
          ? 'started'
          : action === 'stop'
          ? 'stopped (resources released & billing paused)'
          : 'terminated permanently';
      toast.push('success', `VM "${vm.name}" ${label}`);
      setTerminateTarget(null);
      await onRefresh();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : `Failed to ${action} VM`;
      toast.push('error', `Cannot ${action} VM`, msg);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Virtual Machines
          </h2>
          <p className="text-xs font-mono text-muted mt-0.5 tabular-nums">
            {vms.filter((v) => v.state === 'running').length} running ·{' '}
            {vms.filter((v) => v.state === 'stopped').length} stopped ·{' '}
            {vms.filter((v) => v.state === 'terminated').length} terminated
          </p>
        </div>
        <button onClick={onOpenCreateVm} className="btn-primary">
          <Plus className="h-3.5 w-3.5" />
          Deploy Instance
        </button>
      </div>

      {/* Filter toolbar */}
      <Card className="p-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter instances by name, tenant, host, or OS image..."
              className="infra-input pl-8 py-1.5 text-xs"
            />
          </div>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="infra-select py-1.5 text-xs"
          >
            <option value="all">All states</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
            <option value="terminated">Terminated</option>
          </select>
          <select
            value={hostFilter}
            onChange={(e) => setHostFilter(e.target.value)}
            className="infra-select py-1.5 text-xs"
          >
            <option value="all">All hosts</option>
            {hosts.map((h) => (
              <option key={h.id} value={h.id}>
                {h.id} ({h.hostname})
              </option>
            ))}
          </select>
        </div>
      </Card>

      {/* RunPod-style instance table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Cpu className="h-5 w-5" />}
            title="No compute instances found"
            description={
              vms.length === 0
                ? 'Launch your first virtual machine to evaluate Best-Fit/First-Fit placement and live billing.'
                : 'Try adjusting your search or filter criteria.'
            }
            action={
              vms.length === 0 && (
                <button onClick={onOpenCreateVm} className="btn-primary">
                  <Plus className="h-3.5 w-3.5" />
                  Deploy Instance
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-elevated/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <th className="px-4 py-2.5">Instance</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Host Node</th>
                  <th className="px-4 py-2.5">Resources</th>
                  <th className="px-4 py-2.5">Image</th>
                  <th className="px-4 py-2.5">Scheduler</th>
                  <th className="px-4 py-2.5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                {filtered.map((vm) => {
                  const isBusy = busyId === vm.id;
                  return (
                    <tr
                      key={vm.id}
                      className="hover:bg-elevated/35 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-ink">{vm.name}</p>
                        <p className="text-[10px] font-mono text-muted mt-0.5">
                          {formatDateTime(vm.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={vm.state} />
                      </td>
                      <td className="px-4 py-3 text-ink/90">{vm.tenantName}</td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-[11px] text-ink">{vm.hostId}</p>
                        <p className="text-[10px] font-mono text-muted">{vm.hostname}</p>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-ink/90 whitespace-nowrap">
                        {vm.vcpu} vCPU <span className="text-muted">·</span> {vm.ramGb} GB
                      </td>
                      <td className="px-4 py-3 text-muted">{vm.osImageName}</td>
                      <td className="px-4 py-3">
                        <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-muted">
                          {vm.placementPolicyUsed}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {vm.state === 'running' && (
                            <>
                              <button
                                disabled={isBusy}
                                onClick={() => runAction(vm, 'stop')}
                                title="Stop VM (releases CPU/RAM & pauses billing)"
                                className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 transition-colors"
                              >
                                <Square className="h-3 w-3" />
                                Stop
                              </button>
                              {user?.role === 'admin' && (
                                <button
                                  disabled={isBusy}
                                  onClick={() => setMigratingVm(vm)}
                                  title="Live migrate to another host"
                                  className="inline-flex items-center gap-1 rounded border border-accent/35 bg-accent/15 px-2 py-1 text-[11px] font-medium text-accent-soft hover:bg-accent/25 disabled:opacity-50 transition-colors"
                                >
                                  <ArrowRightLeft className="h-3 w-3" />
                                  Migrate
                                </button>
                              )}
                            </>
                          )}
                          {vm.state === 'stopped' && (
                            <button
                              disabled={isBusy}
                              onClick={() => runAction(vm, 'start')}
                              title="Restart VM (checks host capacity)"
                              className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors"
                            >
                              <Play className="h-3 w-3" />
                              Start
                            </button>
                          )}
                          {vm.state !== 'terminated' && (
                            <button
                              disabled={isBusy}
                              onClick={() => setTerminateTarget(vm)}
                              title="Terminate VM permanently"
                              className="inline-flex items-center justify-center rounded border border-line bg-canvas p-1.5 text-muted hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50 transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {tenants.length === 0 && user?.role === 'admin' && (
        <p className="text-xs text-amber-300">
          No tenants found. Seed the database or create a tenant first.
        </p>
      )}

      <MigrateVmModal
        vm={migratingVm}
        hosts={hosts}
        onClose={() => setMigratingVm(null)}
        onMigrated={onRefresh}
      />

      <ConfirmModal
        open={!!terminateTarget}
        title="Terminate Instance"
        message={`Permanently terminate "${terminateTarget?.name}"? Its CPU and RAM will be released immediately, and historical billing records will remain intact.`}
        confirmLabel="Terminate"
        destructive
        loading={busyId === terminateTarget?.id}
        onConfirm={() => {
          if (terminateTarget) void runAction(terminateTarget, 'terminate');
        }}
        onClose={() => setTerminateTarget(null)}
      />
    </div>
  );
}
