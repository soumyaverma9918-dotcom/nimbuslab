import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth, signToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  tenantName: z.string().min(2).max(100),
  department: z.string().min(2).max(80).default('CSE'),
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();

    const userRes = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: 'admin' | 'tenant';
      tenant_id: string | null;
      tenant_name: string | null;
    }>(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.tenant_id, t.name AS tenant_name
       FROM users u
       LEFT JOIN tenants t ON t.id = u.tenant_id
       WHERE u.email = $1`,
      [email]
    );

    if (userRes.rows.length === 0) {
      throw new AppError(401, 'Invalid email or password');
    }

    const row = userRes.rows[0];
    const valid = await bcrypt.compare(body.password, row.password_hash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password');
    }

    const user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      tenantId: row.tenant_id,
    };
    const token = signToken(user);

    res.json({
      token,
      user: {
        ...user,
        tenantName: row.tenant_name,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * On-demand self-service tenant registration.
 * Creates a brand-new isolated tenant org + tenant user account.
 */
router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const email = body.email.toLowerCase().trim();
    const slug = body.tenantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);

    if (!slug) {
      throw new AppError(400, 'Tenant name must include alphanumeric characters.');
    }

    const result = await withTransaction(async (client) => {
      const existingUser = await client.query(`SELECT id FROM users WHERE email = $1`, [
        email,
      ]);
      if (existingUser.rows.length > 0) {
        throw new AppError(409, 'An account with this email already exists.');
      }

      const tenantRes = await client.query<{ id: string; name: string }>(
        `INSERT INTO tenants (name, slug, department, contact_email)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name`,
        [body.tenantName.trim(), slug, body.department.trim(), email]
      );
      const tenant = tenantRes.rows[0];

      const hash = await bcrypt.hash(body.password, 10);
      const userRes = await client.query<{
        id: string;
        email: string;
        full_name: string;
        role: 'tenant';
        tenant_id: string;
      }>(
        `INSERT INTO users (email, password_hash, full_name, role, tenant_id)
         VALUES ($1, $2, $3, 'tenant', $4)
         RETURNING id, email, full_name, role, tenant_id`,
        [email, hash, body.fullName.trim(), tenant.id]
      );

      const u = userRes.rows[0];
      const user = {
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        role: u.role,
        tenantId: u.tenant_id,
      };
      return {
        token: signToken(user),
        user: { ...user, tenantName: tenant.name },
      };
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    let tenantName: string | null = null;
    if (req.user?.tenantId) {
      const t = await query<{ name: string }>(`SELECT name FROM tenants WHERE id = $1`, [
        req.user.tenantId,
      ]);
      tenantName = t.rows[0]?.name || null;
    }

    res.json({
      user: {
        ...req.user,
        tenantName,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
