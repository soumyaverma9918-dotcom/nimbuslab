import React from 'react';
import { Loader2, X } from 'lucide-react';
import { HostState, VmState } from '../types';

export function StatusBadge({
  status,
}: {
  status: VmState | HostState | string;
}) {
  const styles: Record<string, string> = {
    running: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    stopped: 'bg-amber-50 text-amber-700 border-amber-200',
    terminated: 'bg-slate-100 text-slate-600 border-slate-200',
    powered_off: 'bg-slate-100 text-slate-600 border-slate-200',
    created: 'bg-blue-50 text-blue-700 border-blue-200',
    started: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    migrated: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    autoscaled: 'bg-violet-50 text-violet-700 border-violet-200',
  };

  const dotStyles: Record<string, string> = {
    running: 'bg-emerald-500',
    active: 'bg-emerald-500',
    stopped: 'bg-amber-500',
    terminated: 'bg-slate-400',
    powered_off: 'bg-slate-400',
    created: 'bg-blue-500',
    started: 'bg-emerald-500',
    migrated: 'bg-indigo-500',
    autoscaled: 'bg-violet-500',
  };

  const label = status.replace('_', ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${
        styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${dotStyles[status] || 'bg-slate-400'}`}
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
    <div className={`rounded-lg border border-slate-200 bg-white ${className}`}>
      {children}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  subtitle,
  icon,
}: {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon && <span className="text-slate-400">{icon}</span>}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </div>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
    </Card>
  );
}

export function UtilizationBar({
  label,
  used,
  total,
  unit,
  percent,
  colorClass = 'bg-blue-600',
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
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="text-slate-500 tabular-nums">
          {used} / {total} {unit} ({clamped.toFixed(1)}%)
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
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
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]">
      <div
        className={`w-full ${maxWidth} rounded-lg border border-slate-200 bg-white shadow-xl overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description && (
              <p className="mt-0.5 text-xs text-slate-500">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 -mr-1 rounded"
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
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-medium text-slate-900">{title}</h3>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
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
