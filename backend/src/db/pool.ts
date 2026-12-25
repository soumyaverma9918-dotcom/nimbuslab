import { Pool, PoolClient, QueryResultRow } from 'pg';
import { ENV } from '../config/env';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!ENV.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not configured. Please set it in backend/.env to connect to Supabase PostgreSQL.'
    );
  }

  if (!pool) {
    pool = new Pool({
      connectionString: ENV.DATABASE_URL,
      ssl: ENV.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    pool.on('error', (err) => {
      console.error('[db] Unexpected idle client error:', err.message);
    });
  }

  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
) {
  return getPool().query<T>(text, params);
}

/**
 * Runs a callback inside an ACID PostgreSQL transaction.
 * Automatically rolls back on any thrown error.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
