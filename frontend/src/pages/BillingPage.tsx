import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Clock, Cpu, MemoryStick, Receipt } from 'lucide-react';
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
import { Tenant, TenantBillReport } from '../types';
import {
  Card,
  EmptyState,
  formatCurrency,
  formatDateTime,
  LoadingSpinner,
  MetricCard,
  StatusBadge,
} from '../components/ui';

export function BillingPage({
  tenants,
  selectedTenantId,
  onSelectTenant,
}: {
  tenants: Tenant[];
  selectedTenantId: string;
  onSelectTenant: (id: string) => void;
}) {
  const { user, config } = useAuth();
  const toast = useToast();

  const [bill, setBill] = useState<TenantBillReport | null>(null);
  const [tenantName, setTenantName] = useState('');
  const [loading, setLoading] = useState(false);
  const [expandedVmId, setExpandedVmId] = useState<string | null>(null);

  const effectiveTenantId =
    user?.role === 'tenant'
      ? user.tenantId || ''
      : selectedTenantId || tenants[0]?.id || '';

  useEffect(() => {
    if (!effectiveTenantId) return;
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await api.getTenantBill(effectiveTenantId);
        if (active) {
          setBill(res.bill);
          setTenantName(res.tenant.name);
        }
      } catch (err) {
        if (active) {
          toast.push(
            'error',
            'Failed to load billing report',
            err instanceof ApiError ? err.message : 'Unable to fetch bill'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [effectiveTenantId, toast]);

  const chartData = (bill?.vmBreakdown || []).map((vm) => ({
    name: vm.vmName,
    CPU: vm.cpuCost,
    RAM: vm.ramCost,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Metered Billing & Invoices
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculated strictly from actual Running periods in the event log · ₹
            {config?.cpuCostPerVcpuHour ?? 3}/vCPU-hr & ₹
            {config?.ramCostPerGbHour ?? 0.5}/GB-hr
          </p>
        </div>

        {user?.role === 'admin' && tenants.length > 0 && (
          <select
            value={effectiveTenantId}
            onChange={(e) => onSelectTenant(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.department})
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Computing event-log invoice..." />
      ) : !bill ? (
        <Card>
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="Select a tenant to view billing"
            description="Billing reports are computed live from immutable VM Running periods."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label={`Total Bill (${tenantName || 'Tenant'})`}
              value={formatCurrency(bill.totalCost, bill.currencySymbol)}
              subtitle="Stopped periods billed at ₹0.00"
              icon={<Receipt className="h-4 w-4" />}
            />
            <MetricCard
              label="CPU Usage Charges"
              value={formatCurrency(bill.totalCpuCost, bill.currencySymbol)}
              subtitle={`Rate: ${bill.currencySymbol}${bill.rates.cpuPerVcpuHour}/vCPU-hour`}
              icon={<Cpu className="h-4 w-4" />}
            />
            <MetricCard
              label="RAM Usage Charges"
              value={formatCurrency(bill.totalRamCost, bill.currencySymbol)}
              subtitle={`Rate: ${bill.currencySymbol}${bill.rates.ramPerGbHour}/GB-hour`}
              icon={<MemoryStick className="h-4 w-4" />}
            />
            <MetricCard
              label="Total Running Hours"
              value={`${bill.totalRunningHours.toFixed(4)} h`}
              subtitle={`${bill.vmBreakdown.length} VM(s) billed`}
              icon={<Clock className="h-4 w-4" />}
            />
          </div>

          {chartData.length > 0 && (
            <Card className="p-4">
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Cost Breakdown by Virtual Machine
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Stacked CPU vs RAM metered charges in INR
              </p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(val: number) => `${bill.currencySymbol}${val.toFixed(2)}`}
                      contentStyle={{
                        backgroundColor: '#fff',
                        border: '1px solid #E2E8F0',
                        borderRadius: 6,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="CPU" stackId="a" fill="#2563EB" maxBarSize={36} />
                    <Bar dataKey="RAM" stackId="a" fill="#64748B" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* VM-wise invoice table with expandable Running Periods */}
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                VM-Wise Billing & Running Periods
              </h3>
              <span className="text-[11px] text-slate-500">
                Click any row to inspect exact start/stop intervals
              </span>
            </div>
            {bill.vmBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                No virtual machines have been created by this tenant yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2.5">VM</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Spec</th>
                      <th className="px-4 py-2.5 text-right">Running Hours</th>
                      <th className="px-4 py-2.5 text-right">CPU Cost</th>
                      <th className="px-4 py-2.5 text-right">RAM Cost</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bill.vmBreakdown.map((vm) => {
                      const isExpanded = expandedVmId === vm.vmId;
                      return (
                        <React.Fragment key={vm.vmId}>
                          <tr
                            onClick={() =>
                              setExpandedVmId(isExpanded ? null : vm.vmId)
                            }
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="px-4 py-3 font-medium text-slate-900">
                              <div className="flex items-center gap-1.5">
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                )}
                                <span>{vm.vmName}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={vm.state} />
                            </td>
                            <td className="px-4 py-3 tabular-nums text-slate-600">
                              {vm.vcpu} vCPU · {vm.ramGb} GB
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                              {vm.totalRunningHours.toFixed(4)} h
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                              {formatCurrency(vm.cpuCost, bill.currencySymbol)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                              {formatCurrency(vm.ramCost, bill.currencySymbol)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                              {formatCurrency(vm.totalCost, bill.currencySymbol)}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={7} className="px-6 py-3">
                                <p className="text-[11px] font-semibold text-slate-700 mb-2">
                                  Metered Running Intervals ({vm.periods.length})
                                </p>
                                <div className="space-y-1.5">
                                  {vm.periods.map((p, idx) => (
                                    <div
                                      key={idx}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-1.5 text-[11px] tabular-nums"
                                    >
                                      <span className="text-slate-600">
                                        {formatDateTime(p.startedAt)} →{' '}
                                        {p.isActive ? (
                                          <strong className="text-emerald-700">
                                            Active (now)
                                          </strong>
                                        ) : (
                                          formatDateTime(p.stoppedAt)
                                        )}
                                      </span>
                                      <span className="text-slate-500">
                                        {p.durationSeconds.toFixed(0)}s ({p.durationHours.toFixed(4)} h)
                                      </span>
                                      <span className="font-medium text-slate-900">
                                        {formatCurrency(p.totalCost, bill.currencySymbol)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
