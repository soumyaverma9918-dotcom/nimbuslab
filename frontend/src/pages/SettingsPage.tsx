import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Server, Sliders } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { HealthResponse, PlacementPolicy } from '../types';
import { Card } from '../components/ui';

export function SettingsPage({
  onPolicyChanged,
}: {
  onPolicyChanged: () => Promise<void>;
}) {
  const { user, config, refreshConfig } = useAuth();
  const toast = useToast();

  const [savingPolicy, setSavingPolicy] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  async function checkHealth() {
    setCheckingHealth(true);
    try {
      const data = await api.getHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setCheckingHealth(false);
    }
  }

  useEffect(() => {
    void checkHealth();
  }, []);

  async function changePolicy(policy: PlacementPolicy) {
    setSavingPolicy(true);
    try {
      await api.updatePlacementPolicy(policy);
      await refreshConfig();
      await onPolicyChanged();
      toast.push(
        'success',
        'Placement policy updated',
        `New VMs will be placed using ${policy === 'best-fit' ? 'Best-Fit' : 'First-Fit'}.`
      );
    } catch (err) {
      toast.push(
        'error',
        'Policy update failed',
        err instanceof ApiError ? err.message : 'Unable to switch policy'
      );
    } finally {
      setSavingPolicy(false);
    }
  }

  const parameterRows = config
    ? [
        ['Physical hosts', `${config.physicalHostCount}`],
        ['Physical CPU per host', `${config.physicalCpuPerHost} cores`],
        ['Physical RAM per host', `${config.physicalRamPerHostGb} GB`],
        ['CPU overcommit ratio', `${config.cpuOvercommitRatio}×`],
        ['Virtual CPU capacity per host', `${config.virtualCpuPerHost} vCPU`],
        ['RAM overcommit allowed', config.allowRamOvercommit ? 'Yes' : 'No (strict physical cap)'],
        ['Total cluster vCPU pool', `${config.totalVirtualCpu} vCPU`],
        ['Total cluster RAM pool', `${config.totalRamGb} GB`],
        ['Default placement algorithm', config.defaultPlacementPolicy],
        ['CPU billing rate', `${config.currencySymbol}${config.cpuCostPerVcpuHour} / vCPU-hour`],
        ['RAM billing rate', `${config.currencySymbol}${config.ramCostPerGbHour.toFixed(2)} / GB-hour`],
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">
          System Settings & Configuration
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          All system parameters are read live from{' '}
          <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">
            backend/src/config/system.config.ts
          </code>
          .
        </p>
      </div>

      {/* Placement Policy Switcher */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-blue-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                VM Placement Scheduling Policy
              </h3>
              <p className="text-xs text-slate-500">
                {user?.role === 'admin'
                  ? 'Changes persist in PostgreSQL and apply immediately to subsequent VM launches.'
                  : 'Only cluster administrators can modify the active placement policy.'}
              </p>
            </div>
          </div>
          {savingPolicy && <Loader2 className="h-4 w-4 animate-spin text-blue-600" />}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(['best-fit', 'first-fit'] as PlacementPolicy[]).map((policy) => {
            const active = config?.activePlacementPolicy === policy;
            return (
              <button
                key={policy}
                disabled={user?.role !== 'admin' || savingPolicy || active}
                onClick={() => changePolicy(policy)}
                className={`text-left rounded-lg border p-4 transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    {policy === 'best-fit' ? 'Best-Fit (Default)' : 'First-Fit'}
                  </span>
                  {active && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {policy === 'best-fit'
                    ? 'Places each VM on the active host that leaves the smallest unused RAM & vCPU slack, minimizing fragmentation.'
                    : 'Scans hosts in order (host-1 → host-4) and places the VM on the first active node with enough capacity.'}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Centralized parameters */}
        <Card className="p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Centralized Parameters (PDF Page 1)
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {parameterRows.map(([label, val]) => (
              <div key={label} className="py-2 flex items-center justify-between gap-4">
                <span className="text-slate-600">{label}</span>
                <span className="font-mono font-medium text-slate-900">{val}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Backend /health check */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">API Health Check</h3>
            </div>
            <button
              onClick={checkHealth}
              disabled={checkingHealth}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              {checkingHealth ? 'Checking...' : 'Re-check'}
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Live response from mandatory <code className="font-mono">GET /health</code> endpoint:
          </p>
          <pre className="rounded-md border border-slate-200 bg-slate-950 p-3 text-[11px] font-mono text-emerald-400 overflow-x-auto">
            {health
              ? JSON.stringify(health, null, 2)
              : 'Unable to reach /health endpoint'}
          </pre>
        </Card>
      </div>
    </div>
  );
}
