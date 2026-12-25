import fs from 'fs';
import path from 'path';
import { closePool, getPool } from './pool';
import { validateRuntimeEnv } from '../config/env';

async function runMigrations() {
  validateRuntimeEnv();
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log('[db:migrate] Applying schema.sql to PostgreSQL...');
  await getPool().query(sql);
  console.log('[db:migrate] Schema applied successfully.');
}

runMigrations()
  .catch((err) => {
    console.error('[db:migrate] Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
