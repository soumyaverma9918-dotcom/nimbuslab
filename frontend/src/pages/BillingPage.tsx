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
  DARK_TOOLTIP_STYLE,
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
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Billing & Usage
          </h2>
          <p className="text-xs font-mono text-muted mt-0.5 tabular-nums">
            Derived strictly from Running intervals · ₹{config?.cpuCostPerVcpuHour ?? 3}/vCPU-hr · ₹
            {config?.ramCostPerGbHour ?? 0.5}/GB-hr
          </p>
        </div>

        {user?.role === 'admin' && tenants.length > 0 && (
          <select
            value={effectiveTenantId}
            onChange={(e) => onSelectTenant(e.target.value)}
            className="infra-select text-xs py-1.5"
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
            title="Select a tenant to inspect usage"
            description="Billing reports are computed live from immutable VM Running periods."
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <MetricCard
              label={`Total Bill · ${tenantName || 'Tenant'}`}
              value={formatCurrency(bill.totalCost, bill.currencySymbol)}
              subtitle="Stopped periods billed at ₹0.00"
              icon={<Receipt className="h-4 w-4" />}
              accentValue
            />
            <MetricCard
              label="CPU Charges"
              value={formatCurrency(bill.totalCpuCost, bill.currencySymbol)}
              subtitle={`${bill.currencySymbol}${bill.rates.cpuPerVcpuHour}/vCPU-hour`}
              icon={<Cpu className="h-4 w-4" />}
            />
            <MetricCard
              label="RAM Charges"
              value={formatCurrency(bill.totalRamCost, bill.currencySymbol)}
              subtitle={`${bill.currencySymbol}${bill.rates.ramPerGbHour}/GB-hour`}
              icon={<MemoryStick className="h-4 w-4" />}
            />
            <MetricCard
              label="Running Hours"
              value={`${bill.totalRunningHours.toFixed(4)}h`}
              subtitle={`${bill.vmBreakdown.length} metered VM(s)`}
              icon={<Clock className="h-4 w-4" />}
            />
          </div>

          {chartData.length > 0 && (
            <Card className="p-4">
              <h3 className="text-sm font-semibold text-ink mb-0.5">
                Cost Breakdown by Instance
              </h3>
              <p className="text-xs text-muted mb-4">
                Stacked CPU vs RAM metered charges (INR)
              </p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#29263A" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#9290A5', fontFamily: 'JetBrains Mono' }}
                      axisLine={{ stroke: '#29263A' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#9290A5' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val: number) => `${bill.currencySymbol}${val.toFixed(2)}`}
                      contentStyle={DARK_TOOLTIP_STYLE}
                      cursor={{ fill: '#1C1B2B', opacity: 0.6 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11, color: '#9290A5' }} />
                    <Bar dataKey="CPU" stackId="a" fill="#7C3AED" maxBarSize={34} />
                    <Bar dataKey="RAM" stackId="a" fill="#A78BFA" opacity={0.6} radius={[3, 3, 0, 0]} maxBarSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-elevated/30">
              <h3 className="text-sm font-semibold text-ink">
                Instance Invoices & Running Periods
              </h3>
              <span className="text-[11px] text-muted">
                Click row to expand start/stop intervals
              </span>
            </div>
            {bill.vmBreakdown.length === 0 ? (
              <p className="text-xs text-muted py-10 text-center">
                No virtual machines have been launched by this tenant yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-line bg-elevated/50 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      <th className="px-4 py-2.5">Instance</th>
                      <th className="px-4 py-2.5">State</th>
                      <th className="px-4 py-2.5">Spec</th>
                      <th className="px-4 py-2.5 text-right">Running</th>
                      <th className="px-4 py-2.5 text-right">CPU Cost</th>
                      <th className="px-4 py-2.5 text-right">RAM Cost</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {bill.vmBreakdown.map((vm) => {
                      const isExpanded = expandedVmId === vm.vmId;
                      return (
                        <React.Fragment key={vm.vmId}>
                          <tr
                            onClick={() =>
                              setExpandedVmId(isExpanded ? null : vm.vmId)
                            }
                            className="hover:bg-elevated/35 cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-3 font-mono font-semibold text-ink">
                              <div className="flex items-center gap-1.5">
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5 text-accent-soft" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 text-muted" />
                                )}
                                <span>{vm.vmName}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={vm.state} />
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-muted">
                              {vm.vcpu}v / {vm.ramGb}G
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-ink/90">
                              {vm.totalRunningHours.toFixed(4)}h
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">
                              {formatCurrency(vm.cpuCost, bill.currencySymbol)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-muted">
                              {formatCurrency(vm.ramCost, bill.currencySymbol)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-accent-soft">
                              {formatCurrency(vm.totalCost, bill.currencySymbol)}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-canvas">
                              <td colSpan={7} className="px-6 py-3">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted mb-2">
                                  Metered Intervals ({vm.periods.length})
                                </p>
                                <div className="space-y-1.5">
                                  {vm.periods.map((p, idx) => (
                                    <div
                                      key={idx}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-card px-3 py-1.5 text-[11px] font-mono tabular-nums"
                                    >
                                      <span className="text-muted">
                                        {formatDateTime(p.startedAt)} →{' '}
                                        {p.isActive ? (
                                          <strong className="text-emerald-300">
                                            active (now)
                                          </strong>
                                        ) : (
                                          <span className="text-ink/90">
                                            {formatDateTime(p.stoppedAt)}
                                          </span>
                                        )}
                                      </span>
                                      <span className="text-muted">
                                        {p.durationSeconds.toFixed(0)}s ({p.durationHours.toFixed(4)}h)
                                      </span>
                                      <span className="font-semibold text-ink">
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
