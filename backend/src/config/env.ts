import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const isProd = process.env.NODE_ENV === 'production';

export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 5000),
  DATABASE_URL: process.env.DATABASE_URL || '',
  DATABASE_SSL: process.env.DATABASE_SSL !== 'false',
  JWT_SECRET: process.env.JWT_SECRET || (isProd ? '' : 'dev-only-change-in-production-nimbuslab'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  STUDENT_ROLL_NO: process.env.STUDENT_ROLL_NO || '2500320101176',
  GIT_COMMIT_SHA: process.env.GIT_COMMIT_SHA || '',
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || 'admin@nimbuslab.edu',
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || '',
  SEED_DEMO_TENANT_PASSWORD: process.env.SEED_DEMO_TENANT_PASSWORD || '',
};

export function validateRuntimeEnv(): void {
  const missing: string[] = [];
  if (!ENV.DATABASE_URL) missing.push('DATABASE_URL');
  if (isProd && !ENV.JWT_SECRET) missing.push('JWT_SECRET');
  if (missing.length > 0) {
    console.warn(`[env] Missing required environment variables: ${missing.join(', ')}`);
  }
}
