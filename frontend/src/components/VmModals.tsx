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
      title="Deploy Virtual Machine"
      description={`Scheduler: ${
        config?.activePlacementPolicy === 'first-fit' ? 'first-fit' : 'best-fit'
      } · CPU overcommit ${config?.cpuOvercommitRatio ?? 1.5}× · Strict physical RAM`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-muted mb-1.5">
            Instance Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={64}
            placeholder="e.g. python-lab-node-01"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="infra-input font-mono"
          />
        </div>

        {user?.role === 'admin' && (
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Tenant Workspace
            </label>
            <select
              required
              value={effectiveTenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="infra-select w-full"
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
            <label className="block text-xs font-medium text-muted mb-1.5">
              vCPU (max {config?.virtualCpuPerHost ?? 24})
            </label>
            <input
              type="number"
              required
              min={1}
              max={config?.virtualCpuPerHost ?? 24}
              value={vcpu}
              onChange={(e) => setVcpu(Number(e.target.value))}
              className="infra-input font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              RAM GB (max {config?.virtualRamPerHostGb ?? 32})
            </label>
            <input
              type="number"
              required
              min={1}
              max={config?.virtualRamPerHostGb ?? 32}
              value={ramGb}
              onChange={(e) => setRamGb(Number(e.target.value))}
              className="infra-input font-mono tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-muted mb-1.5">
            Operating System Image
          </label>
          <select
            value={osImageId}
            onChange={(e) => setOsImageId(e.target.value)}
            className="infra-select w-full"
          >
            {(config?.osImages || []).map((img) => (
              <option key={img.id} value={img.id}>
                {img.name} (min {img.minVcpu} vCPU, {img.minRamGb} GB RAM)
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-muted">
            {config?.osImages.find((i) => i.id === osImageId)?.description}
          </p>
        </div>

        <div className="rounded-md border border-line bg-canvas px-3.5 py-2.5 flex items-center justify-between text-xs">
          <span className="text-muted">Metered rate while running</span>
          <span className="font-mono font-semibold text-accent-soft tabular-nums">
            {config?.currencySymbol || '₹'}
            {estimatedHourly.toFixed(2)} / hr
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !effectiveTenantId}
            className="btn-primary"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Deploy Instance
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
      description={`Source: ${vm.hostname} · Requires ${vm.vcpu} vCPU & ${vm.ramGb} GB free RAM`}
    >
      <form onSubmit={handleMigrate} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-xs font-medium text-muted">
            Destination Compute Host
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
                    ? 'border-accent bg-accent/10'
                    : 'border-line bg-canvas hover:bg-elevated/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="targetHost"
                    value={host.id}
                    checked={selected}
                    onChange={() => setTargetHostId(host.id)}
                    className="accent-accent"
                  />
                  <div>
                    <p className="text-xs font-semibold font-mono text-ink">
                      {host.hostname}
                    </p>
                    <p className="text-[11px] font-mono text-muted tabular-nums mt-0.5">
                      free: {host.freeCpu} vCPU · {host.freeRamGb} GB RAM · {host.status}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                    fits
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                      : 'bg-red-500/10 text-red-300 border-red-500/25'
                  }`}
                >
                  {fits ? 'Compatible' : 'Insufficient'}
                </span>
              </label>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-medium text-muted mb-1.5">
            Reason (audit log)
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            className="infra-input"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !targetHostId}
            className="btn-primary"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRightLeft className="h-3.5 w-3.5" />
            )}
            Migrate Instance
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
      <p className="text-xs text-muted leading-relaxed">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={loading} className="btn-secondary">
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50 ${
            destructive
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-accent hover:bg-accent-hover'
          }`}
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
