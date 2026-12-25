import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Cloud,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface DemoAccount {
  id: string;
  label: string;
  role: 'admin' | 'tenant';
  scope: string;
  email: string;
  password: string;
}

const DEMO_ADMIN_PASSWORD = (import.meta.env.VITE_DEMO_ADMIN_PASSWORD || '').trim();
const DEMO_TENANT_PASSWORD = (import.meta.env.VITE_DEMO_TENANT_PASSWORD || '').trim();

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'admin',
    label: 'Cluster Admin',
    role: 'admin',
    scope: 'all hosts, tenants, migration & billing',
    email: 'admin@nimbuslab.edu',
    password: DEMO_ADMIN_PASSWORD,
  },
  {
    id: 'csea',
    label: 'CSE-A Python Lab',
    role: 'tenant',
    scope: 'isolated VMs & metered billing',
    email: 'csea@nimbuslab.edu',
    password: DEMO_TENANT_PASSWORD,
  },
  {
    id: 'aiml',
    label: 'AI & ML Project Group',
    role: 'tenant',
    scope: 'isolated VMs & metered billing',
    email: 'aiml@nimbuslab.edu',
    password: DEMO_TENANT_PASSWORD,
  },
  {
    id: 'ds',
    label: 'Data Systems Batch',
    role: 'tenant',
    scope: 'isolated VMs & metered billing',
    email: 'ds@nimbuslab.edu',
    password: DEMO_TENANT_PASSWORD,
  },
];

export function LoginPage() {
  const { login, register, config } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Credentials popover state
  const [credsOpen, setCredsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!credsOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setCredsOpen(false);
    }
    function onClickOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setCredsOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [credsOpen]);

  function handleFill(account: DemoAccount) {
    setMode('login');
    setError(null);
    setEmail(account.email);
    setPassword(account.password);
    setCredsOpen(false);

    if (account.password) {
      toast.push('info', `Filled ${account.label} credentials`, account.email);
    } else {
      toast.push(
        'info',
        `Filled ${account.label} email`,
        'Enter password (or set VITE_DEMO_*_PASSWORD in env for full autofill).'
      );
      setTimeout(() => passwordInputRef.current?.focus(), 60);
    }
  }

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      toast.push('error', 'Clipboard unavailable', 'Copy the value manually.');
    }
  }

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
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Top bar with Credentials popover trigger */}
      <header className="w-full flex items-center justify-between px-5 lg:px-8 h-14 border-b border-line/60">
        <div className="flex items-center gap-2 text-xs font-mono text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span>nimbuslab · iaas-console</span>
        </div>

        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setCredsOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-mono font-medium uppercase tracking-wider transition-colors ${
              credsOpen
                ? 'border-accent bg-accent/15 text-accent-soft'
                : 'border-line bg-card text-accent-soft hover:border-accent/50 hover:bg-elevated'
            }`}
            aria-expanded={credsOpen}
            aria-haspopup="dialog"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Credentials</span>
          </button>

          {credsOpen && (
            <div
              role="dialog"
              aria-label="Test Credentials"
              className="absolute right-0 mt-2 w-[320px] sm:w-[340px] z-50 rounded-lg border border-line bg-card shadow-2xl shadow-black/70 overflow-hidden"
            >
              {/* Popover header */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-line bg-elevated/50">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-accent-soft">
                  Test Logins
                </span>
                <button
                  type="button"
                  onClick={() => setCredsOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-muted hover:text-ink transition-colors"
                >
                  <span>close</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Account list */}
              <div className="divide-y divide-line max-h-[420px] overflow-y-auto">
                {DEMO_ACCOUNTS.map((acct) => (
                  <div key={acct.id} className="p-3.5 space-y-2 hover:bg-elevated/25 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-ink truncate">
                            {acct.label}
                          </span>
                          <span className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[9px] font-mono uppercase text-muted">
                            {acct.role}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted mt-0.5 leading-snug">
                          {acct.scope}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleFill(acct)}
                        className="inline-flex items-center gap-1 shrink-0 rounded border border-accent/35 bg-accent/15 px-2 py-1 text-[11px] font-mono font-medium text-accent-soft hover:bg-accent/25 transition-colors"
                      >
                        <ArrowUpRight className="h-3 w-3" />
                        fill
                      </button>
                    </div>

                    {/* Email row */}
                    <button
                      type="button"
                      onClick={() => void handleCopy(`${acct.id}-email`, acct.email)}
                      className="w-full flex items-center justify-between gap-2 rounded border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-mono text-ink/90 hover:border-[#3A3651] transition-colors"
                    >
                      <span className="truncate">{acct.email}</span>
                      {copiedKey === `${acct.id}-email` ? (
                        <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                      ) : (
                        <Copy className="h-3 w-3 text-muted shrink-0" />
                      )}
                    </button>

                    {/* Password row (only displayed if provided via env var) */}
                    {acct.password && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(`${acct.id}-pw`, acct.password)}
                        className="w-full flex items-center justify-between gap-2 rounded border border-line bg-canvas px-2.5 py-1.5 text-[11px] font-mono text-muted hover:text-ink hover:border-[#3A3651] transition-colors"
                      >
                        <span className="truncate tracking-wider">••••••••••</span>
                        {copiedKey === `${acct.id}-pw` ? (
                          <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                        ) : (
                          <Copy className="h-3 w-3 text-muted shrink-0" />
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main auth card */}
      <div className="flex-1 flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-[400px]">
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
                  ref={passwordInputRef}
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
    </div>
  );
}
