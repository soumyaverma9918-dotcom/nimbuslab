import bcrypt from 'bcryptjs';
import { closePool, withTransaction } from './pool';
import { SYSTEM_CONFIG } from '../config/system.config';
import { ENV, validateRuntimeEnv } from '../config/env';

/**
 * Idempotent seed script.
 * Initializes:
 * - Default placement policy in system_settings
 * - Exactly 4 physical hosts from SYSTEM_CONFIG
 * - Demo tenants (CSE classes/project groups)
 * - Admin user + demo tenant users (passwords read strictly from env vars)
 * - Default auto-scaling group for bonus demo
 */
async function seed() {
  validateRuntimeEnv();

  if (!ENV.SEED_ADMIN_PASSWORD || !ENV.SEED_DEMO_TENANT_PASSWORD) {
    console.error(
      '[db:seed] Set SEED_ADMIN_PASSWORD and SEED_DEMO_TENANT_PASSWORD in backend/.env before seeding.'
    );
    process.exit(1);
  }

  await withTransaction(async (client) => {
    // 1. Default placement policy
    await client.query(
      `INSERT INTO system_settings (key, value)
       VALUES ('placement_policy', $1)
       ON CONFLICT (key) DO NOTHING`,
      [SYSTEM_CONFIG.DEFAULT_PLACEMENT_POLICY]
    );

    // 2. Initialize the 4 physical hosts using centralized SYSTEM_CONFIG
    for (const host of SYSTEM_CONFIG.INITIAL_HOSTS) {
      await client.query(
        `INSERT INTO hosts (
           id, hostname, rack, zone,
           physical_cpu, physical_ram_gb,
           virtual_cpu_capacity, virtual_ram_capacity_gb, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
         ON CONFLICT (id) DO UPDATE SET
           hostname = EXCLUDED.hostname,
           rack = EXCLUDED.rack,
           zone = EXCLUDED.zone,
           physical_cpu = EXCLUDED.physical_cpu,
           physical_ram_gb = EXCLUDED.physical_ram_gb,
           virtual_cpu_capacity = EXCLUDED.virtual_cpu_capacity,
           virtual_ram_capacity_gb = EXCLUDED.virtual_ram_capacity_gb`,
        [
          host.id,
          host.hostname,
          host.rack,
          host.zone,
          SYSTEM_CONFIG.PHYSICAL_CPU_PER_HOST,
          SYSTEM_CONFIG.PHYSICAL_RAM_PER_HOST_GB,
          SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST,
          SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB,
        ]
      );
    }

    // 3. Seed demo tenants
    const tenants = [
      {
        name: 'CSE-A Python Lab',
        slug: 'cse-a-python-lab',
        department: 'CSE',
        contactEmail: 'csea-lab@nimbuslab.edu',
      },
      {
        name: 'AI & ML Project Group',
        slug: 'aiml-project-group',
        department: 'CSE AIML',
        contactEmail: 'aiml-team@nimbuslab.edu',
      },
      {
        name: 'Data Systems Batch',
        slug: 'data-systems-batch',
        department: 'CSE DS',
        contactEmail: 'ds-batch@nimbuslab.edu',
      },
    ];

    const tenantMap = new Map<string, string>();
    for (const tenant of tenants) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO tenants (name, slug, department, contact_email)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [tenant.name, tenant.slug, tenant.department, tenant.contactEmail]
      );
      tenantMap.set(tenant.slug, res.rows[0].id);
    }

    // 4. Seed Admin user
    const adminHash = await bcrypt.hash(ENV.SEED_ADMIN_PASSWORD, 10);
    await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id)
       VALUES ($1, $2, 'Cluster Administrator', 'admin', NULL)
       ON CONFLICT (email) DO NOTHING`,
      [ENV.SEED_ADMIN_EMAIL.toLowerCase(), adminHash]
    );

    // 5. Seed Tenant users
    const tenantHash = await bcrypt.hash(ENV.SEED_DEMO_TENANT_PASSWORD, 10);
    const tenantUsers = [
      {
        email: 'csea@nimbuslab.edu',
        fullName: 'CSE-A Lab Coordinator',
        slug: 'cse-a-python-lab',
      },
      {
        email: 'aiml@nimbuslab.edu',
        fullName: 'AIML Project Lead',
        slug: 'aiml-project-group',
      },
      {
        email: 'ds@nimbuslab.edu',
        fullName: 'Data Systems Lead',
        slug: 'data-systems-batch',
      },
    ];

    for (const user of tenantUsers) {
      const tenantId = tenantMap.get(user.slug);
      if (!tenantId) continue;
      await client.query(
        `INSERT INTO users (email, password_hash, full_name, role, tenant_id)
         VALUES ($1, $2, $3, 'tenant', $4)
         ON CONFLICT (email) DO NOTHING`,
        [user.email, tenantHash, user.fullName, tenantId]
      );
    }

    // 6. Initial baseline utilization snapshots for heatmap if none exist
    const snapCount = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM utilization_snapshots`
    );
    if (Number(snapCount.rows[0].count) === 0) {
      for (const host of SYSTEM_CONFIG.INITIAL_HOSTS) {
        await client.query(
          `INSERT INTO utilization_snapshots (
             host_id, cpu_used, cpu_capacity, ram_used_gb, ram_capacity_gb, running_vms
           ) VALUES ($1, 0, $2, 0, $3, 0)`,
          [
            host.id,
            SYSTEM_CONFIG.VIRTUAL_CPU_PER_HOST,
            SYSTEM_CONFIG.VIRTUAL_RAM_PER_HOST_GB,
          ]
        );
      }
    }

    // 7. Default auto-scaling group template (Bonus feature)
    const cseaId = tenantMap.get('cse-a-python-lab');
    if (cseaId) {
      await client.query(
        `INSERT INTO autoscale_groups (
           name, tenant_id, cpu_threshold_percent,
           template_vcpu, template_ram_gb, template_os_image_id, enabled
         ) VALUES ($1, $2, $3, $4, $5, $6, true)
         ON CONFLICT (name) DO NOTHING`,
        [
          'python-lab-asg',
          cseaId,
          SYSTEM_CONFIG.DEFAULT_AUTOSCALE_CPU_THRESHOLD_PERCENT,
          2,
          4,
          'ubuntu-24.04-lts',
        ]
      );
    }
  });

  console.log('[db:seed] Seed completed successfully.');
}

seed()
  .catch((err) => {
    console.error('[db:seed] Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
