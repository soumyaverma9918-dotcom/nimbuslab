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
          <h2 className="text-lg font-semibold text-slate-900">Virtual Machines</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {vms.filter((v) => v.state === 'running').length} running ·{' '}
            {vms.filter((v) => v.state === 'stopped').length} stopped ·{' '}
            {vms.filter((v) => v.state === 'terminated').length} terminated
          </p>
        </div>
        <button
          onClick={onOpenCreateVm}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Create VM
        </button>
      </div>

      {/* Filters */}
      <Card className="p-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by VM name, tenant, host, or OS image..."
              className="w-full rounded-md border border-slate-200 pl-9 pr-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All states</option>
            <option value="running">Running</option>
            <option value="stopped">Stopped</option>
            <option value="terminated">Terminated</option>
          </select>
          <select
            value={hostFilter}
            onChange={(e) => setHostFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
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

      {/* Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Cpu className="h-5 w-5" />}
            title="No virtual machines match"
            description={
              vms.length === 0
                ? 'Provision your first lab VM to test Best-Fit/First-Fit placement and live billing.'
                : 'Try clearing your search or filter selections.'
            }
            action={
              vms.length === 0 && (
                <button
                  onClick={onOpenCreateVm}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create VM
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">VM Name</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Host</th>
                  <th className="px-4 py-2.5">Spec</th>
                  <th className="px-4 py-2.5">OS Image</th>
                  <th className="px-4 py-2.5">Policy</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((vm) => {
                  const isBusy = busyId === vm.id;
                  return (
                    <tr key={vm.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{vm.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {formatDateTime(vm.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={vm.state} />
                      </td>
                      <td className="px-4 py-3 text-slate-700">{vm.tenantName}</td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-[11px] text-slate-800">{vm.hostId}</p>
                        <p className="text-[10px] text-slate-400">{vm.hostname}</p>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700 whitespace-nowrap">
                        {vm.vcpu} vCPU · {vm.ramGb} GB
                      </td>
                      <td className="px-4 py-3 text-slate-600">{vm.osImageName}</td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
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
                                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                              >
                                <Square className="h-3 w-3" />
                                Stop
                              </button>
                              {user?.role === 'admin' && (
                                <button
                                  disabled={isBusy}
                                  onClick={() => setMigratingVm(vm)}
                                  title="Live migrate to another host"
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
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
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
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
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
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

      {/* Subtle footer note for tenants */}
      {tenants.length === 0 && user?.role === 'admin' && (
        <p className="text-xs text-amber-700">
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
        title="Terminate Virtual Machine"
        message={`Are you sure you want to permanently terminate "${terminateTarget?.name}"? Its CPU and RAM will be freed immediately and historical billing records will be preserved.`}
        confirmLabel="Terminate VM"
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
