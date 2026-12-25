-- ============================================================
-- NimbusLab — PostgreSQL Schema (Supabase Free Tier)
-- Cloud Hackathon 2026 · Problem 1
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Runtime settings (active placement policy, etc.)
CREATE TABLE IF NOT EXISTS system_settings (
  key VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Multi-tenant organizations (classes, labs, project groups)
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL UNIQUE,
  slug VARCHAR(80) NOT NULL UNIQUE,
  department VARCHAR(120) NOT NULL DEFAULT 'CSE',
  contact_email VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Users with role-based access control
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'tenant')),
  tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tenant_user_must_have_tenant CHECK (
    (role = 'admin') OR (role = 'tenant' AND tenant_id IS NOT NULL)
  )
);

-- Physical hypervisor hosts (4 hosts initialized from system.config.ts)
CREATE TABLE IF NOT EXISTS hosts (
  id VARCHAR(32) PRIMARY KEY,
  hostname VARCHAR(120) NOT NULL UNIQUE,
  rack VARCHAR(32) NOT NULL,
  zone VARCHAR(32) NOT NULL,
  physical_cpu INT NOT NULL CHECK (physical_cpu > 0),
  physical_ram_gb INT NOT NULL CHECK (physical_ram_gb > 0),
  virtual_cpu_capacity INT NOT NULL CHECK (virtual_cpu_capacity >= physical_cpu),
  virtual_ram_capacity_gb INT NOT NULL CHECK (virtual_ram_capacity_gb = physical_ram_gb),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'powered_off')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Virtual Machines
-- Allocated CPU/RAM on hosts is derived dynamically from rows where state = 'running'
-- inside SELECT ... FOR UPDATE transactions so counters can never drift.
CREATE TABLE IF NOT EXISTS virtual_machines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  host_id VARCHAR(32) NOT NULL REFERENCES hosts(id) ON DELETE RESTRICT,
  vcpu INT NOT NULL CHECK (vcpu >= 1 AND vcpu <= 64),
  ram_gb INT NOT NULL CHECK (ram_gb >= 1 AND ram_gb <= 128),
  os_image_id VARCHAR(64) NOT NULL,
  state VARCHAR(20) NOT NULL CHECK (state IN ('running', 'stopped', 'terminated')),
  placement_policy_used VARCHAR(20) NOT NULL CHECK (placement_policy_used IN ('best-fit', 'first-fit')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  terminated_at TIMESTAMPTZ
);

-- Immutable VM Lifecycle Event Log (source of truth for billing & audit)
CREATE TABLE IF NOT EXISTS vm_events (
  id BIGSERIAL PRIMARY KEY,
  vm_id UUID NOT NULL REFERENCES virtual_machines(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type VARCHAR(30) NOT NULL CHECK (
    event_type IN ('created', 'started', 'stopped', 'terminated', 'migrated', 'autoscaled')
  ),
  host_id VARCHAR(32) REFERENCES hosts(id) ON DELETE SET NULL,
  from_host_id VARCHAR(32) REFERENCES hosts(id) ON DELETE SET NULL,
  to_host_id VARCHAR(32) REFERENCES hosts(id) ON DELETE SET NULL,
  vcpu_snapshot INT NOT NULL CHECK (vcpu_snapshot >= 1),
  ram_gb_snapshot INT NOT NULL CHECK (ram_gb_snapshot >= 1),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Explicit migration audit log
CREATE TABLE IF NOT EXISTS migrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vm_id UUID NOT NULL REFERENCES virtual_machines(id) ON DELETE CASCADE,
  from_host_id VARCHAR(32) NOT NULL REFERENCES hosts(id) ON DELETE RESTRICT,
  to_host_id VARCHAR(32) NOT NULL REFERENCES hosts(id) ON DELETE RESTRICT,
  initiated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  migrated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bonus: Utilization snapshots for host utilization heatmap over time
CREATE TABLE IF NOT EXISTS utilization_snapshots (
  id BIGSERIAL PRIMARY KEY,
  host_id VARCHAR(32) NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
  cpu_used INT NOT NULL DEFAULT 0,
  cpu_capacity INT NOT NULL,
  ram_used_gb INT NOT NULL DEFAULT 0,
  ram_capacity_gb INT NOT NULL,
  running_vms INT NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bonus: Auto-scaling groups
CREATE TABLE IF NOT EXISTS autoscale_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  cpu_threshold_percent INT NOT NULL CHECK (cpu_threshold_percent >= 10 AND cpu_threshold_percent <= 100),
  template_vcpu INT NOT NULL CHECK (template_vcpu >= 1 AND template_vcpu <= 24),
  template_ram_gb INT NOT NULL CHECK (template_ram_gb >= 1 AND template_ram_gb <= 32),
  template_os_image_id VARCHAR(64) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_scaled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS autoscale_group_members (
  group_id UUID NOT NULL REFERENCES autoscale_groups(id) ON DELETE CASCADE,
  vm_id UUID NOT NULL REFERENCES virtual_machines(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, vm_id)
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_vms_host_state ON virtual_machines(host_id, state);
CREATE INDEX IF NOT EXISTS idx_vms_tenant ON virtual_machines(tenant_id);
CREATE INDEX IF NOT EXISTS idx_vm_events_vm_time ON vm_events(vm_id, occurred_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_vm_events_tenant_time ON vm_events(tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_migrations_time ON migrations(migrated_at DESC);
CREATE INDEX IF NOT EXISTS idx_snapshots_host_time ON utilization_snapshots(host_id, recorded_at DESC);
