import React, { useState } from 'react';
import { Building2, Loader2, Plus, Receipt } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Tenant } from '../types';
import { Card, EmptyState, formatCurrency, Modal } from '../components/ui';

export function TenantsPage({
  tenants,
  onRefresh,
  onViewBill,
}: {
  tenants: Tenant[];
  onRefresh: () => Promise<void>;
  onViewBill: (tenantId: string) => void;
}) {
  const { user, config } = useAuth();
  const toast = useToast();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createTenant({
        name: name.trim(),
        department,
        contactEmail: contactEmail.trim() || undefined,
      });
      toast.push(
        'success',
        'Tenant created',
        `"${name.trim()}" is ready for isolated VM provisioning.`
      );
      setName('');
      setContactEmail('');
      setShowCreate(false);
      await onRefresh();
    } catch (err) {
      toast.push(
        'error',
        'Failed to create tenant',
        err instanceof ApiError ? err.message : 'Unable to create tenant'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Tenants</h2>
          <p className="text-xs text-muted mt-0.5">
            {user?.role === 'admin'
              ? 'Isolated classes, labs, and project groups sharing the physical host pool.'
              : 'Your isolated tenant workspace and live resource usage.'}
          </p>
        </div>
        {user?.role === 'admin' && (
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            <Plus className="h-3.5 w-3.5" />
            Add Tenant
          </button>
        )}
      </div>

      {tenants.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No tenants provisioned"
            description="Create a tenant organization to allocate isolated virtual machines and track usage."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tenants.map((tenant) => (
            <Card
              key={tenant.id}
              className="p-4 flex flex-col justify-between gap-4 hover:border-[#3A3651]"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-ink truncate">
                      {tenant.name}
                    </h3>
                    <p className="text-xs text-muted mt-0.5">{tenant.department}</p>
                  </div>
                  <span className="rounded border border-line bg-canvas px-2 py-0.5 font-mono text-[10px] text-muted shrink-0">
                    {tenant.slug}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md border border-line bg-canvas p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted">
                      Running VMs
                    </p>
                    <p className="text-lg font-mono font-semibold text-ink tabular-nums mt-0.5">
                      {tenant.runningVms}
                    </p>
                    <p className="text-[10px] font-mono text-muted">
                      {tenant.stoppedVms}S · {tenant.terminatedVms}T
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-canvas p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted">
                      Allocated
                    </p>
                    <p className="text-sm font-mono font-semibold text-ink tabular-nums mt-1">
                      {tenant.totalCpuAllocated} vCPU
                    </p>
                    <p className="text-[11px] font-mono text-muted tabular-nums">
                      {tenant.totalRamAllocatedGb} GB RAM
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted">
                    Accrued Bill
                  </p>
                  <p className="text-sm font-mono font-semibold text-accent-soft tabular-nums">
                    {formatCurrency(tenant.totalBillCost, config?.currencySymbol)}
                  </p>
                </div>
                <button
                  onClick={() => onViewBill(tenant.id)}
                  className="btn-secondary"
                >
                  <Receipt className="h-3.5 w-3.5 text-accent-soft" />
                  Billing
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Tenant Workspace"
        description="Creates an isolated namespace for a class, lab, or student project group."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Tenant Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. CSE-C Cloud Lab"
              className="infra-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="infra-select w-full"
            >
              <option>CSE</option>
              <option>CSE AIML</option>
              <option>CSE DS</option>
              <option>IT</option>
              <option>ECE</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">
              Contact Email (optional)
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="coordinator@nimbuslab.edu"
              className="infra-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Tenant
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
