import { randomUUID } from 'node:crypto';
import pino from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app';
import { migrate } from '../../src/db/migrate';
import { createPool } from '../../src/db/pool';
import { testDatabaseUrl } from './database-url';

export const testSecret = 'rightstrack-integration-test-secret-only';
export const demoPassword = 'LongTestPassword123!';
export const describePostgres = describe;

export function testFixture(authLimit = 100) {
  const schema = `test_${randomUUID().replaceAll('-', '')}`;
  const connection = testDatabaseUrl();
  const pool = createPool(connection, schema);
  const logger = pino({ level: 'silent' });
  const api = request(
    createApp({ pool, jwtSecret: testSecret, logger, authLimit }),
  );
  beforeAll(() => migrate(connection, 'up', schema), 20000);
  afterAll(async () => {
    await pool.end();
    const admin = createPool(connection);
    try {
      // The schema identifier is generated from a UUID above.
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await admin.end();
    }
  }, 20000);

  const auth = '/api/v1/auth';
  const register = (
    email: string,
    role?: 'admin' | 'viewer',
    token?: string,
  ) => {
    const pending = api.post(`${auth}/register`);
    if (token) pending.set('Authorization', `Bearer ${token}`);
    return pending.send({ email, password: demoPassword, role });
  };
  async function login(email: string) {
    const result = await api
      .post(`${auth}/login`)
      .send({ email, password: demoPassword })
      .expect(200);
    return String(result.body.data.token);
  }
  return { api, pool, register, login };
}
