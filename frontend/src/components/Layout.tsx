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
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RefreshCw,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageId } from '../types';

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: PageId; label: string; icon: React.ReactNode }>;
}> = [
  {
    heading: 'Infrastructure',
    items: [
      { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
      { id: 'vms', label: 'Virtual Machines', icon: <Cpu className="h-4 w-4" /> },
      { id: 'hosts', label: 'Compute Hosts', icon: <HardDrive className="h-4 w-4" /> },
    ],
  },
  {
    heading: 'Platform',
    items: [
      { id: 'tenants', label: 'Tenants', icon: <Building2 className="h-4 w-4" /> },
      { id: 'billing', label: 'Billing & Usage', icon: <Receipt className="h-4 w-4" /> },
    ],
  },
  {
    heading: 'Observability',
    items: [
      { id: 'monitoring', label: 'Monitoring', icon: <Activity className="h-4 w-4" /> },
      { id: 'events', label: 'Activity Logs', icon: <ScrollText className="h-4 w-4" /> },
      { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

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
  const [collapsed, setCollapsed] = useState(false);

  const pageTitle = ALL_ITEMS.find((i) => i.id === activePage)?.label || 'Overview';

  const renderSidebarInner = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col bg-sidebar select-none">
      {/* Brand header */}
      <div
        className={`flex h-14 items-center border-b border-line ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-white">
            <Cloud className="h-4 w-4" />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-ink leading-tight truncate">
                NimbusLab
              </div>
              <div className="text-[10px] font-mono text-muted leading-none mt-0.5 truncate">
                iaas-cluster-01
              </div>
            </div>
          )}
        </div>

        {!isCollapsed && !isMobile && (
          <button
            onClick={() => setCollapsed(true)}
            title="Collapse sidebar"
            className="p-1 rounded text-muted hover:text-ink hover:bg-elevated transition-colors"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {isCollapsed && !isMobile && (
        <div className="flex justify-center pt-2.5 pb-1">
          <button
            onClick={() => setCollapsed(false)}
            title="Expand sidebar"
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-elevated transition-colors"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted/70">
                {group.heading}
              </div>
            )}
            {group.items.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileOpen(false);
                  }}
                  title={isCollapsed ? item.label : undefined}
                  className={`relative w-full flex items-center rounded-md text-[13px] font-medium transition-colors ${
                    isCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5'
                  } ${
                    isActive
                      ? 'bg-elevated text-ink'
                      : 'text-muted hover:bg-elevated/60 hover:text-ink'
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r bg-accent-soft" />
                  )}
                  <span className={isActive ? 'text-accent-soft' : 'text-muted'}>
                    {item.icon}
                  </span>
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom user profile */}
      <div className="border-t border-line p-2.5">
        <div
          className={`flex items-center ${
            isCollapsed ? 'justify-center' : 'justify-between gap-2 px-1.5 py-1'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-7 w-7 rounded-md border border-line bg-elevated flex items-center justify-center text-[11px] font-semibold text-accent-soft shrink-0 uppercase">
                {user?.fullName?.[0] || 'U'}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-ink leading-tight">
                  {user?.fullName}
                </p>
                <p className="truncate text-[10px] font-mono text-muted mt-0.5">
                  {user?.role === 'admin' ? 'role:admin' : user?.tenantName || 'tenant'}
                </p>
              </div>
            </div>
          )}
          <button
            onClick={logout}
            title="Sign out"
            className="rounded-md p-1.5 text-muted hover:bg-elevated hover:text-ink transition-colors shrink-0"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col border-r border-line sticky top-0 h-screen transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[60px]' : 'w-60'
        }`}
      >
        {renderSidebarInner(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] border-r border-line h-full">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 p-1 rounded text-muted hover:text-ink hover:bg-elevated"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarInner(false, true)}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-line bg-canvas/95 px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-line bg-card text-muted hover:text-ink hover:bg-elevated"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-muted font-normal">Console</span>
              <span className="hidden sm:inline text-line">/</span>
              <h1 className="font-semibold text-ink tracking-tight truncate">
                {pageTitle}
              </h1>
            </div>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded border border-line bg-card px-2 py-0.5 text-[11px] font-mono text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-soft" />
              {config?.activePlacementPolicy === 'first-fit' ? 'first-fit' : 'best-fit'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center rounded border border-line bg-card px-2 py-0.5 text-[11px] font-medium text-muted">
              {user?.role === 'admin' ? 'Admin' : user?.tenantName || 'Tenant'}
            </span>
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="btn-secondary"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-muted ${refreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Sync</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
