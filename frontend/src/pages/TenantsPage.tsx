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
      toast.push('success', 'Tenant created', `"${name.trim()}" is ready for VM provisioning.`);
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
          <h2 className="text-lg font-semibold text-slate-900">Tenants</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.role === 'admin'
              ? 'Isolated classes, labs, and project groups sharing the physical host pool.'
              : 'Your isolated tenant workspace and live resource usage.'}
          </p>
        </div>
        {user?.role === 'admin' && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Tenant
          </button>
        )}
      </div>

      {tenants.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No tenants yet"
            description="Create a tenant organization to allocate isolated virtual machines and track usage."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tenants.map((tenant) => (
            <Card key={tenant.id} className="p-4 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{tenant.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{tenant.department}</p>
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                    {tenant.slug}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[10px] text-slate-500 uppercase">Running VMs</p>
                    <p className="text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      {tenant.runningVms}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {tenant.stoppedVms} stopped · {tenant.terminatedVms} term.
                    </p>
                  </div>
                  <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[10px] text-slate-500 uppercase">Active Usage</p>
                    <p className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                      {tenant.totalCpuAllocated} vCPU
                    </p>
                    <p className="text-[11px] text-slate-600 tabular-nums">
                      {tenant.totalRamAllocatedGb} GB RAM
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Accrued Bill</p>
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(tenant.totalBillCost, config?.currencySymbol)}
                  </p>
                </div>
                <button
                  onClick={() => onViewBill(tenant.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Receipt className="h-3.5 w-3.5 text-blue-600" />
                  View Bill
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add New Tenant"
        description="Creates an isolated organization for a class, lab, or student project group."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tenant Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. CSE-C Cloud Lab"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option>CSE</option>
              <option>CSE AIML</option>
              <option>CSE DS</option>
              <option>IT</option>
              <option>ECE</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contact Email (optional)
            </label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="coordinator@nimbuslab.edu"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Tenant
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
