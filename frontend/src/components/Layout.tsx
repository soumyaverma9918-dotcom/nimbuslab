import React, { useState } from 'react';
import {
  Activity,
  Building2,
  Cloud,
  Cpu,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageId } from '../types';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'vms', label: 'Virtual Machines', icon: <Cpu className="h-4 w-4" /> },
  { id: 'hosts', label: 'Hosts', icon: <HardDrive className="h-4 w-4" /> },
  { id: 'tenants', label: 'Tenants', icon: <Building2 className="h-4 w-4" /> },
  { id: 'billing', label: 'Billing', icon: <Receipt className="h-4 w-4" /> },
  { id: 'monitoring', label: 'Monitoring', icon: <Activity className="h-4 w-4" /> },
  { id: 'events', label: 'Events', icon: <ScrollText className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

export function Layout({
  activePage,
  onNavigate,
  onRefresh,
  refreshing,
  children,
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onRefresh: () => void;
  refreshing: boolean;
  children: React.ReactNode;
}) {
  const { user, config, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pageTitle = NAV_ITEMS.find((i) => i.id === activePage)?.label || 'Overview';

  const SidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white">
          <Cloud className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight text-slate-900">
            NimbusLab
          </div>
          <div className="text-[10px] text-slate-500 leading-none">
            Mini IaaS Console
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Footer user profile */}
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {user?.fullName}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {user?.role === 'admin' ? 'Cluster Admin' : user?.tenantName || 'Tenant'}
            </p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 h-full">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 p-1 text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold text-slate-900">{pageTitle}</h1>
            <span className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Policy: {config?.activePlacementPolicy === 'first-fit' ? 'First-Fit' : 'Best-Fit'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden md:inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
              {user?.role === 'admin' ? 'Admin' : `Tenant · ${user?.tenantName || ''}`}
            </span>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
