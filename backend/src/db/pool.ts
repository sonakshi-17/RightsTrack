import { Pool, type PoolClient } from 'pg';

export function createPool(connectionString: string, schema?: string) {
  if (schema && !/^[a-z_][a-z0-9_]*$/.test(schema)) {
    throw new Error('Invalid PostgreSQL schema name');
  }
  return new Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    options: `-c DateStyle=ISO,YMD -c TimeZone=UTC${schema ? ` -c search_path=${schema}` : ''}`,
  });
}

export async function transaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let releaseError: Error | undefined;
  try {
    await client.query('BEGIN');
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError =
        rollbackError instanceof Error
          ? rollbackError
          : new Error('Rollback failed');
      throw new AggregateError(
        [error, rollbackError],
        'Transaction and rollback failed',
      );
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
