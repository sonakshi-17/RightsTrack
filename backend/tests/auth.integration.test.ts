import jwt from 'jsonwebtoken';
import {
  demoPassword,
  describePostgres,
  testFixture,
  testSecret,
} from './support/postgres';

const prefix = '/api/v1/auth';
describePostgres('authentication API', () => {
  const { api, pool, register, login } = testFixture();
  const adminEmail = 'admin@example.test';
  const viewerEmail = 'viewer@example.test';
  let adminToken: string;
  let viewerToken: string;

  it('boots the first account as admin and hashes its password', async () => {
    const response = await register(' ADMIN@example.test ', 'viewer').expect(
      201,
    );
    expect(response.body.data).toEqual({
      id: expect.any(String),
      email: adminEmail,
      role: 'admin',
    });
    const result = await pool.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      [adminEmail],
    );
    expect(result.rows[0]?.password_hash).toMatch(/^\$2b\$12\$/);
    expect(result.rows[0]?.password_hash).not.toContain(demoPassword);
  });

  it('returns a JWT and an HttpOnly session cookie on valid login', async () => {
    const response = await api
      .post(`${prefix}/login`)
      .send({ email: adminEmail, password: demoPassword })
      .expect(200);
    adminToken = response.body.data.token;
    expect(adminToken.split('.')).toHaveLength(3);
    expect(response.headers['set-cookie']?.[0]).toMatch(
      /HttpOnly; SameSite=Strict/i,
    );
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('requires authentication to register after bootstrap', async () => {
    const response = await register(viewerEmail).expect(401);
    expect(response.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('allows an admin to register a viewer', async () => {
    const response = await register(viewerEmail, undefined, adminToken).expect(
      201,
    );
    expect(response.body.data.role).toBe('viewer');
    viewerToken = await login(viewerEmail);
  });

  it('denies registration to viewers', async () => {
    await register('new@example.test', 'admin', viewerToken).expect(403);
  });

  it('returns a conflict for a duplicate email', async () => {
    const response = await register(
      viewerEmail.toUpperCase(),
      'viewer',
      adminToken,
    ).expect(409);
    expect(response.body.error.code).toBe('DUPLICATE');
  });

  it.each(['missing@example.test', adminEmail])(
    'rejects invalid credentials for %s',
    async (email) => {
      const response = await api
        .post(`${prefix}/login`)
        .send({ email, password: 'wrong' })
        .expect(401);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    },
  );

  it('returns the current user from a bearer token', async () => {
    const response = await api
      .get(`${prefix}/me`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);
    expect(response.body.data.role).toBe('viewer');
  });

  it('rejects expired JWTs', async () => {
    const token = jwt.sign({ email: adminEmail, role: 'admin' }, testSecret, {
      subject: 'c0000000-0000-4000-8000-000000000001',
      issuer: 'rightstrack',
      audience: 'rightstrack-api',
      expiresIn: -1,
    });
    const response = await api
      .get(`${prefix}/me`)
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('reads the browser cookie and clears it on logout', async () => {
    const session = await api
      .post(`${prefix}/login`)
      .send({ email: viewerEmail, password: demoPassword })
      .expect(200);
    const cookie = session.headers['set-cookie']?.[0]?.split(';')[0] ?? '';
    await api.get(`${prefix}/me`).set('Cookie', cookie).expect(200);
    const response = await api
      .post(`${prefix}/logout`)
      .set('Cookie', cookie)
      .expect(204);
    expect(response.headers['set-cookie']?.[0]).toMatch(
      /rightstrack_session=;/,
    );
    await api.get(`${prefix}/me`).expect(401);
  });

  it('rejects cross-origin cookie-authenticated writes', async () => {
    await api
      .post(`${prefix}/register`)
      .set('Cookie', `rightstrack_session=${adminToken}`)
      .set('Origin', 'https://other.example')
      .send({ email: 'new@example.test', password: demoPassword })
      .expect(403);
  });

  it('reports validation errors by field', async () => {
    const response = await api
      .post(`${prefix}/login`)
      .send({ email: 'invalid', password: '' })
      .expect(422);
    expect(response.body.error.details).toMatchObject({
      email: expect.any(Array),
      password: expect.any(Array),
    });
  });

  it('uses a consistent error envelope for invalid JSON and unknown routes', async () => {
    const invalid = await api
      .post(`${prefix}/login`)
      .set('Content-Type', 'application/json')
      .send('{x')
      .expect(400);
    expect(invalid.body.error.code).toBe('INVALID_JSON');
    const missing = await api.get('/api/v1/unknown').expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('checks database readiness through the health endpoint', async () => {
    const response = await api.get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('serves Swagger UI and the matching OpenAPI specification', async () => {
    const docs = await api.get('/api/docs/').expect(200);
    expect(docs.text).toContain('Swagger UI');
    const spec = await api.get('/api/openapi.json').expect(200);
    expect(spec.body).toMatchObject({
      openapi: '3.0.3',
      servers: [{ url: '/api/v1' }],
      paths: { '/reports/royalties': { get: expect.any(Object) } },
    });
  });
});

describePostgres('account bootstrap concurrency and auth throttling', () => {
  const { api, register } = testFixture(2);

  it('allows exactly one first registration and rate limits later attempts', async () => {
    const results = await Promise.all([
      register('one@example.test'),
      register('two@example.test'),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([
      201, 401,
    ]);
    const blocked = await api
      .post(`${prefix}/login`)
      .send({ email: 'one@example.test', password: demoPassword })
      .expect(429);
    expect(blocked.body.error.code).toBe('RATE_LIMIT');
  });
});
