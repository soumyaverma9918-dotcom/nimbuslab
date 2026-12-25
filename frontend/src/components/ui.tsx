import React from 'react';
import { Loader2, X } from 'lucide-react';
import { HostState, VmState } from '../types';

export function StatusBadge({
  status,
}: {
  status: VmState | HostState | string;
}) {
  const styles: Record<string, string> = {
    running: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    active: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    stopped: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    terminated: 'bg-zinc-500/10 text-muted border-line',
    powered_off: 'bg-zinc-500/10 text-muted border-line',
    created: 'bg-accent/15 text-accent-soft border-accent/30',
    started: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    migrated: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    autoscaled: 'bg-accent/15 text-accent-soft border-accent/30',
  };

  const dotStyles: Record<string, string> = {
    running: 'bg-emerald-400',
    active: 'bg-emerald-400',
    stopped: 'bg-amber-400',
    terminated: 'bg-muted/70',
    powered_off: 'bg-muted/70',
    created: 'bg-accent-soft',
    started: 'bg-emerald-400',
    migrated: 'bg-sky-400',
    autoscaled: 'bg-accent-soft',
  };

  const label = status.replace('_', ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium capitalize leading-none tracking-tight ${
        styles[status] || 'bg-elevated text-muted border-line'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${dotStyles[status] || 'bg-muted'} ${
          status === 'running' || status === 'active' ? 'opacity-95' : ''
        }`}
      />
      {label}
    </span>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-line bg-card transition-colors ${className}`}
    >
      {children}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  subtitle,
  icon,
  accentValue = false,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  accentValue?: boolean;
}) {
  return (
    <Card className="p-4 hover:border-[#3A3651]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
          {label}
        </span>
        {icon && (
          <span className="text-muted/80 flex items-center justify-center">
            {icon}
          </span>
        )}
      </div>
      <div
        className={`mt-2.5 text-2xl font-semibold tracking-tight tabular-nums ${
          accentValue ? 'text-accent-soft' : 'text-ink'
        }`}
      >
        {value}
      </div>
      {subtitle && <p className="mt-1 text-xs text-muted">{subtitle}</p>}
    </Card>
  );
}

export function UtilizationBar({
  label,
  used,
  total,
  unit,
  percent,
  colorClass = 'bg-accent',
}: {
  label: string;
  used: number;
  total: number;
  unit: string;
  percent: number;
  colorClass?: string;
}) {
  const clamped = Math.min(Math.max(percent, 0), 100);
  const barColor =
    clamped >= 90 ? 'bg-red-500' : clamped >= 75 ? 'bg-amber-500' : colorClass;

  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1.5">
        <span className="font-medium text-muted">{label}</span>
        <span className="font-mono text-ink/90 tabular-nums">
          {used}
          <span className="text-muted">/{total}</span> {unit}
          <span className="ml-1.5 text-muted">({clamped.toFixed(1)}%)</span>
        </span>
      </div>
      <div className="h-1.5 w-full rounded-sm bg-elevated overflow-hidden">
        <div
          className={`h-full rounded-sm transition-all duration-300 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/70">
      <div
        className={`w-full ${maxWidth} rounded-lg border border-line bg-card shadow-2xl shadow-black/70 overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between border-b border-line bg-elevated/40 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-ink tracking-tight">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs text-muted">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-muted hover:text-ink p-1 -mr-1 rounded transition-colors hover:bg-elevated"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-4">
      <div className="h-10 w-10 rounded-md border border-line bg-elevated text-muted flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <p className="text-xs text-muted mt-1 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-14 text-xs text-muted">
      <Loader2 className="h-4 w-4 animate-spin text-accent-soft" />
      <span>{label}</span>
    </div>
  );
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  return `${symbol}${amount.toFixed(2)}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const DARK_TOOLTIP_STYLE = {
  backgroundColor: '#1C1B2B',
  border: '1px solid #29263A',
  borderRadius: '6px',
  fontSize: '12px',
  color: '#EDE9FE',
  boxShadow: '0 10px 25px rgba(0, 0, 0, 0.45)',
};
