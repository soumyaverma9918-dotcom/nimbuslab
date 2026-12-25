import React, { useState } from 'react';
import { AlertCircle, ArrowRightLeft, Loader2 } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Host, Tenant, VirtualMachine } from '../types';
import { Modal } from './ui';

export function CreateVmModal({
  open,
  onClose,
  tenants,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  tenants: Tenant[];
  onCreated: () => Promise<void>;
}) {
  const { user, config } = useAuth();
  const toast = useToast();

  const [name, setName] = useState('');
  const [tenantId, setTenantId] = useState(
    user?.role === 'tenant' ? user.tenantId || '' : tenants[0]?.id || ''
  );
  const [vcpu, setVcpu] = useState(2);
  const [ramGb, setRamGb] = useState(4);
  const [osImageId, setOsImageId] = useState(
    config?.osImages[0]?.id || 'ubuntu-24.04-lts'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveTenantId =
    user?.role === 'tenant' ? user.tenantId || '' : tenantId || tenants[0]?.id || '';

  const estimatedHourly =
    config
      ? vcpu * config.cpuCostPerVcpuHour + ramGb * config.ramCostPerGbHour
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.createVm({
        name: name.trim(),
        tenantId: effectiveTenantId,
        vcpu: Number(vcpu),
        ramGb: Number(ramGb),
        osImageId,
      });
      toast.push(
        'success',
        `VM "${res.vm.name}" deployed`,
        `Placed on ${res.placement.selectedHostname} via ${res.placement.policyUsed}`
      );
      setName('');
      await onCreated();
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create VM';
      setError(msg);
      toast.push('error', 'Placement rejected', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Virtual Machine"
      description={`Active scheduler: ${
        config?.activePlacementPolicy === 'first-fit' ? 'First-Fit' : 'Best-Fit'
      } · CPU overcommit ${config?.cpuOvercommitRatio ?? 1.5}× · No RAM overcommit`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            VM Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={64}
            placeholder="e.g. python-lab-node-1"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {user?.role === 'admin' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tenant
            </label>
            <select
              required
              value={effectiveTenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.department})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              vCPU Cores (max {config?.virtualCpuPerHost ?? 24})
            </label>
            <input
              type="number"
              required
              min={1}
              max={config?.virtualCpuPerHost ?? 24}
              value={vcpu}
              onChange={(e) => setVcpu(Number(e.target.value))}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              RAM in GB (max {config?.virtualRamPerHostGb ?? 32})
            </label>
            <input
              type="number"
              required
              min={1}
              max={config?.virtualRamPerHostGb ?? 32}
              value={ramGb}
              onChange={(e) => setRamGb(Number(e.target.value))}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Operating System Image
          </label>
          <select
            value={osImageId}
            onChange={(e) => setOsImageId(e.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {(config?.osImages || []).map((img) => (
              <option key={img.id} value={img.id}>
                {img.name} (min {img.minVcpu} vCPU, {img.minRamGb} GB RAM)
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            {config?.osImages.find((i) => i.id === osImageId)?.description}
          </p>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-600">Estimated metered rate while running</span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {config?.currencySymbol || '₹'}
            {estimatedHourly.toFixed(2)} / hour
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !effectiveTenantId}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Deploy VM
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function MigrateVmModal({
  vm,
  hosts,
  onClose,
  onMigrated,
}: {
  vm: VirtualMachine | null;
  hosts: Host[];
  onClose: () => void;
  onMigrated: () => Promise<void>;
}) {
  const toast = useToast();
  const [targetHostId, setTargetHostId] = useState('');
  const [reason, setReason] = useState('Rebalancing cluster load');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!vm) return null;

  const candidates = hosts.filter((h) => h.id !== vm.hostId);

  async function handleMigrate(e: React.FormEvent) {
    e.preventDefault();
    if (!vm || !targetHostId) return;
    setError(null);
    setSubmitting(true);
    try {
      await api.vmAction(vm.id, {
        action: 'migrate',
        targetHostId,
        reason: reason.trim() || undefined,
      });
      toast.push(
        'success',
        'Live migration complete',
        `"${vm.name}" moved from ${vm.hostId} to ${targetHostId}`
      );
      await onMigrated();
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Migration failed';
      setError(msg);
      toast.push('error', 'Migration rejected', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={!!vm}
      onClose={onClose}
      title={`Live Migrate "${vm.name}"`}
      description={`Currently on ${vm.hostname} · Requires ${vm.vcpu} vCPU & ${vm.ramGb} GB free RAM`}
    >
      <form onSubmit={handleMigrate} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            Select destination host
          </label>
          {candidates.map((host) => {
            const fits =
              host.status === 'active' &&
              host.freeCpu >= vm.vcpu &&
              host.freeRamGb >= vm.ramGb;
            const selected = targetHostId === host.id;
            return (
              <label
                key={host.id}
                className={`flex items-center justify-between rounded-md border p-3 cursor-pointer transition-colors ${
                  selected
                    ? 'border-blue-500 bg-blue-50/60'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="targetHost"
                    value={host.id}
                    checked={selected}
                    onChange={() => setTargetHostId(host.id)}
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {host.hostname}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Free: {host.freeCpu} vCPU · {host.freeRamGb} GB RAM · Status:{' '}
                      {host.status}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    fits
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {fits ? 'Compatible' : 'Insufficient'}
                </span>
              </label>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Reason (logged in audit trail)
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !targetHostId}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRightLeft className="h-3.5 w-3.5" />
            )}
            Migrate VM
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50 ${
            destructive
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
