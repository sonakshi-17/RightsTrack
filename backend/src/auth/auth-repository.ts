import type { Pool, PoolClient } from 'pg';
import type { Role, SessionUser } from './auth-schema';

type Credentials = SessionUser & { passwordHash: string };

export function authRepository(pool: Pool) {
  return {
    async findCredentials(email: string) {
      const result = await pool.query<Credentials>(
        'SELECT id, email, role, password_hash AS "passwordHash" FROM users WHERE email = $1',
        [email],
      );
      return result.rows[0];
    },
    async lockRegistration(client: PoolClient) {
      await client.query('SELECT pg_advisory_xact_lock(761240, 1)');
      const result = await client.query('SELECT 1 FROM users LIMIT 1');
      return result.rowCount === 0;
    },
    async create(
      client: PoolClient,
      email: string,
      passwordHash: string,
      role: Role,
    ) {
      const result = await client.query<SessionUser>(
        'INSERT INTO users (email, password_hash, role) VALUES ($1,$2,$3) RETURNING id, email, role',
        [email, passwordHash, role],
      );
      return result.rows[0]!;
    },
  };
}
