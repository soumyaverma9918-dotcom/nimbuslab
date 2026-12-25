import React, { useState } from 'react';
import { AlertCircle, Cloud, Loader2, ShieldCheck } from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, register, config } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ fullName, email, password, tenantName, department });
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail || err.message
          : 'Unable to authenticate. Ensure the backend API is running.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-[400px]">
        {/* Brand */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-white mb-3.5">
            <Cloud className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            NimbusLab
          </h1>
          <p className="text-xs text-muted mt-1">
            Cloud Infrastructure Management Console
          </p>
        </div>

        <div className="rounded-lg border border-line bg-card p-6">
          {/* Segmented control */}
          <div className="flex rounded-md border border-line bg-canvas p-0.5 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-elevated text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-elevated text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Create Tenant
            </button>
          </div>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="infra-input"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-muted mb-1.5">
                      Tenant Name
                    </label>
                    <input
                      type="text"
                      required
                      value={tenantName}
                      onChange={(e) => setTenantName(e.target.value)}
                      placeholder="CSE-B Cloud Lab"
                      className="infra-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1.5">
                      Dept.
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
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@nimbuslab.edu"
                className="infra-input"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="infra-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 text-sm mt-1"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Sign In to Console' : 'Provision Tenant Account'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-line flex items-center gap-2 text-[11px] text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>Multi-tenant isolation · JWT auth · PostgreSQL persistence</span>
          </div>
        </div>

        <p className="mt-5 text-center font-mono text-[11px] text-muted/80 tabular-nums">
          {config
            ? `${config.physicalHostCount} hosts · ${config.totalVirtualCpu} vCPU (${config.cpuOvercommitRatio}×) · ${config.totalRamGb} GB RAM`
            : 'nimbuslab · cloud-hackathon-2026'}
        </p>
      </div>
    </div>
  );
}
