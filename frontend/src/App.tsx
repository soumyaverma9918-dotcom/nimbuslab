import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api/client';
import { Layout } from './components/Layout';
import { LoadingSpinner } from './components/ui';
import { CreateVmModal } from './components/VmModals';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { BillingPage } from './pages/BillingPage';
import { EventsPage } from './pages/EventsPage';
import { HostsPage } from './pages/HostsPage';
import { LoginPage } from './pages/LoginPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { TenantsPage } from './pages/TenantsPage';
import { VmsPage } from './pages/VmsPage';
import {
  Host,
  HostsSummary,
  MigrationEvent,
  PageId,
  Tenant,
  VirtualMachine,
  VmEvent,
} from './types';

function ConsoleApp() {
  const { user, loading: authLoading, refreshConfig } = useAuth();
  const toast = useToast();

  const [activePage, setActivePage] = useState<PageId>('overview');
  const [hosts, setHosts] = useState<Host[]>([]);
  const [summary, setSummary] = useState<HostsSummary | null>(null);
  const [vms, setVms] = useState<VirtualMachine[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [events, setEvents] = useState<VmEvent[]>([]);
  const [migrations, setMigrations] = useState<MigrationEvent[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [showCreateVm, setShowCreateVm] = useState(false);
  const [selectedBillingTenantId, setSelectedBillingTenantId] = useState('');

  const refreshAll = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      const [hostRes, vmRes, tenantRes, eventRes, migRes] = await Promise.all([
        api.getHosts(),
        api.getVms(),
        api.getTenants(),
        api.getEvents(),
        api.getMigrations(),
      ]);
      setHosts(hostRes.hosts);
      setSummary(hostRes.summary);
      setVms(vmRes.vms);
      setTenants(tenantRes.tenants);
      setEvents(eventRes.events);
      setMigrations(migRes.migrations);
      if (!selectedBillingTenantId && tenantRes.tenants.length > 0) {
        setSelectedBillingTenantId(tenantRes.tenants[0].id);
      }
      await refreshConfig();
    } catch (err) {
      toast.push(
        'error',
        'Failed to sync cluster state',
        err instanceof ApiError ? err.message : 'Check that the backend API and database are running.'
      );
    } finally {
      setRefreshing(false);
      setInitialLoaded(true);
    }
  }, [user, refreshConfig, toast, selectedBillingTenantId]);

  useEffect(() => {
    if (user) {
      void refreshAll();
    } else {
      setInitialLoaded(false);
    }
  }, [user?.id]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <LoadingSpinner label="Connecting to NimbusLab..." />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      onRefresh={() => void refreshAll()}
      refreshing={refreshing}
    >
      {!initialLoaded ? (
        <LoadingSpinner label="Loading cluster telemetry..." />
      ) : (
        <>
          {activePage === 'overview' && (
            <OverviewPage
              hosts={hosts}
              summary={summary}
              vms={vms}
              events={events}
              onNavigate={setActivePage}
              onOpenCreateVm={() => setShowCreateVm(true)}
            />
          )}
          {activePage === 'vms' && (
            <VmsPage
              vms={vms}
              hosts={hosts}
              tenants={tenants}
              onRefresh={refreshAll}
              onOpenCreateVm={() => setShowCreateVm(true)}
            />
          )}
          {activePage === 'hosts' && (
            <HostsPage hosts={hosts} summary={summary} onRefresh={refreshAll} />
          )}
          {activePage === 'tenants' && (
            <TenantsPage
              tenants={tenants}
              onRefresh={refreshAll}
              onViewBill={(tenantId) => {
                setSelectedBillingTenantId(tenantId);
                setActivePage('billing');
              }}
            />
          )}
          {activePage === 'billing' && (
            <BillingPage
              tenants={tenants}
              selectedTenantId={selectedBillingTenantId}
              onSelectTenant={setSelectedBillingTenantId}
            />
          )}
          {activePage === 'monitoring' && (
            <MonitoringPage
              hosts={hosts}
              tenants={tenants}
              onRefreshAll={refreshAll}
            />
          )}
          {activePage === 'events' && (
            <EventsPage events={events} migrations={migrations} />
          )}
          {activePage === 'settings' && (
            <SettingsPage onPolicyChanged={refreshAll} />
          )}
        </>
      )}

      <CreateVmModal
        open={showCreateVm}
        onClose={() => setShowCreateVm(false)}
        tenants={tenants}
        onCreated={refreshAll}
      />
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ConsoleApp />
      </AuthProvider>
    </ToastProvider>
  );
}
