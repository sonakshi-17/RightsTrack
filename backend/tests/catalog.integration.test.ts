import { randomUUID } from 'node:crypto';
import { describePostgres, testFixture } from './support/postgres';

describePostgres('catalog API', () => {
  const { api, login, register } = testFixture();
  let admin: string;
  let viewer: string;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  beforeAll(async () => {
    await register('admin@catalog.test').expect(201);
    admin = await login('admin@catalog.test');
    await register('viewer@catalog.test', 'viewer', admin).expect(201);
    viewer = await login('viewer@catalog.test');
  }, 20000);

  it.each([
    ['titles', { name: 'Autumn Films', type: 'film', releaseYear: 2024 }],
    ['rights-holders', { name: 'Autumn Rights', email: 'holder@example.test' }],
    ['licensees', { name: 'Autumn Media' }],
  ])('supports full CRUD for %s with viewer reads', async (resource, data) => {
    const path = `/api/v1/${resource}`;
    const created = await api
      .post(path)
      .set(auth(admin))
      .send(data)
      .expect(201);
    const id = String(created.body.data.id);
    expect(created.body.data).toMatchObject(data);
    const list = await api
      .get(path)
      .query({ q: 'autumn', sortBy: 'name', sortOrder: 'desc', pageSize: 1 })
      .set(auth(viewer))
      .expect(200);
    expect(list.body).toMatchObject({
      data: [{ id }],
      pagination: { total: 1, page: 1, pageSize: 1 },
    });
    const details = await api
      .get(`${path}/${id}`)
      .set(auth(viewer))
      .expect(200);
    expect(details.body.data).toMatchObject(data);
    const update = { ...data, name: 'Winter Partners' };
    await api.put(`${path}/${id}`).set(auth(viewer)).send(update).expect(403);
    const updated = await api
      .put(`${path}/${id}`)
      .set(auth(admin))
      .send(update)
      .expect(200);
    expect(updated.body.data).toMatchObject(update);
    await api.delete(`${path}/${id}`).set(auth(viewer)).expect(403);
    await api.delete(`${path}/${id}`).set(auth(admin)).expect(204);
    await api.get(`${path}/${id}`).set(auth(viewer)).expect(404);
  });

  it('requires authentication and denies viewer creation', async () => {
    await api.get('/api/v1/titles').expect(401);
    await api
      .post('/api/v1/licensees')
      .set(auth(viewer))
      .send({ name: 'Denied' })
      .expect(403);
  });

  it('validates filters, identifiers, sort columns, and bodies', async () => {
    await api
      .get('/api/v1/titles?sortBy=unexpected')
      .set(auth(admin))
      .expect(422);
    await api.get('/api/v1/titles?pageSize=101').set(auth(admin)).expect(422);
    await api.get('/api/v1/titles/invalid').set(auth(admin)).expect(422);
    await api
      .post('/api/v1/titles')
      .set(auth(admin))
      .send({ name: 'Book', type: 'book', releaseYear: 1700 })
      .expect(422);
  });

  it('sorts and paginates filtered titles, including an empty page', async () => {
    for (const [name, type] of [
      ['Cabin', 'film'],
      ['Beacon', 'film'],
      ['Atrium', 'show'],
    ]) {
      await api
        .post('/api/v1/titles')
        .set(auth(admin))
        .send({ name, type, releaseYear: 2025 })
        .expect(201);
    }
    const query = {
      sortBy: 'name',
      sortOrder: 'desc',
      type: 'film',
      releaseYear: 2025,
      pageSize: 1,
    };
    const second = await api
      .get('/api/v1/titles')
      .set(auth(viewer))
      .query({ ...query, page: 2 })
      .expect(200);
    expect(second.body.data.map((row: { name: string }) => row.name)).toEqual([
      'Beacon',
    ]);
    const empty = await api
      .get('/api/v1/titles')
      .set(auth(viewer))
      .query({ ...query, page: 3 })
      .expect(200);
    expect(empty.body).toEqual({
      data: [],
      pagination: { total: 2, page: 3, pageSize: 1 },
    });
  });

  it('sets exact-decimal shares, rejects invalid replacements and preserves the existing distribution', async () => {
    const title = await api
      .post('/api/v1/titles')
      .set(auth(admin))
      .send({ name: 'Shares', type: 'song', releaseYear: 2025 })
      .expect(201);
    const first = await api
      .post('/api/v1/rights-holders')
      .set(auth(admin))
      .send({ name: 'First Holder', email: 'first@example.test' })
      .expect(201);
    const second = await api
      .post('/api/v1/rights-holders')
      .set(auth(admin))
      .send({ name: 'Second Holder', email: 'second@example.test' })
      .expect(201);
    const path = `/api/v1/titles/${title.body.data.id}/rights-holders`;
    const shares = [
      { rightsHolderId: first.body.data.id, sharePercent: '33.33' },
      { rightsHolderId: second.body.data.id, sharePercent: '66.67' },
    ];
    await api.put(path).set(auth(viewer)).send({ shares }).expect(403);
    const saved = await api
      .put(path)
      .set(auth(admin))
      .send({ shares })
      .expect(200);
    expect(saved.body.data).toEqual(
      expect.arrayContaining(shares.map((row) => expect.objectContaining(row))),
    );
    await api
      .put(path)
      .set(auth(admin))
      .send({ shares: [shares[0]] })
      .expect(422);
    await api
      .put(path)
      .set(auth(admin))
      .send({ shares: [shares[0], shares[0]] })
      .expect(422);
    await api
      .put(path)
      .set(auth(admin))
      .send({ shares: [{ rightsHolderId: randomUUID(), sharePercent: 100 }] })
      .expect(409);
    const after = await api.get(path).set(auth(viewer)).expect(200);
    expect(after.body).toEqual(saved.body);
    await api
      .delete(`/api/v1/rights-holders/${first.body.data.id}`)
      .set(auth(admin))
      .expect(409);
    await api
      .delete(`/api/v1/titles/${title.body.data.id}`)
      .set(auth(admin))
      .expect(204);
    await api.get(path).set(auth(viewer)).expect(404);
    await api
      .delete(`/api/v1/rights-holders/${first.body.data.id}`)
      .set(auth(admin))
      .expect(204);
  });

  it('rejects duplicate holder emails case-insensitively', async () => {
    const path = '/api/v1/rights-holders';
    await api
      .post(path)
      .set(auth(admin))
      .send({ name: 'Original Holder', email: 'unique@example.test' })
      .expect(201);
    await api
      .post(path)
      .set(auth(admin))
      .send({ name: 'Duplicate Holder', email: 'UNIQUE@example.test' })
      .expect(409);
  });
});
