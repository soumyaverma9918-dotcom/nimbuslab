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
        <h2 className="text-lg font-semibold tracking-tight text-ink">Settings</h2>
        <p className="text-xs text-muted mt-0.5">
          Parameters loaded live from{' '}
          <code className="rounded border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] text-accent-soft">
            backend/src/config/system.config.ts
          </code>
          .
        </p>
      </div>

      {/* Placement Policy Switcher */}
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4 w-4 text-accent-soft" />
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Scheduling Policy
              </h3>
              <p className="text-xs text-muted">
                {user?.role === 'admin'
                  ? 'Persists in PostgreSQL and applies immediately to new VM deployments.'
                  : 'Read-only — only cluster administrators can switch placement policy.'}
              </p>
            </div>
          </div>
          {savingPolicy && <Loader2 className="h-4 w-4 animate-spin text-accent-soft" />}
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
                    ? 'border-accent bg-accent/10'
                    : 'border-line bg-canvas hover:bg-elevated/60 disabled:opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink">
                    {policy === 'best-fit' ? 'Best-Fit (Default)' : 'First-Fit'}
                  </span>
                  {active && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-accent-soft">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      active
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  {policy === 'best-fit'
                    ? 'Packs each VM onto the active node leaving the smallest leftover RAM & vCPU slack, minimizing fragmentation.'
                    : 'Scans hosts sequentially (host-1 → host-4) and schedules onto the first active node with sufficient room.'}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-ink mb-3">
            Cluster Configuration Parameters
          </h3>
          <div className="divide-y divide-line text-xs">
            {parameterRows.map(([label, val]) => (
              <div key={label} className="py-2.5 flex items-center justify-between gap-4">
                <span className="text-muted">{label}</span>
                <span className="font-mono font-medium text-ink">{val}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-ink">Health Check</h3>
            </div>
            <button
              onClick={checkHealth}
              disabled={checkingHealth}
              className="btn-ghost text-accent-soft hover:text-accent-soft px-2 py-1"
            >
              {checkingHealth ? 'Checking...' : 'Re-run'}
            </button>
          </div>
          <p className="text-xs text-muted">
            Live response from <code className="font-mono text-ink/90">GET /health</code>:
          </p>
          <pre className="rounded-md border border-line bg-canvas p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto leading-relaxed">
            {health
              ? JSON.stringify(health, null, 2)
              : 'Unable to reach /health endpoint'}
          </pre>
        </Card>
      </div>
    </div>
  );
}
