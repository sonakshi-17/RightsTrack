import { randomUUID } from 'node:crypto';
import { describePostgres, testFixture } from './support/postgres';

describePostgres('rights API', () => {
  const { api, login, register } = testFixture();
  const path = '/api/v1/rights';
  let admin: string;
  let viewer: string;
  let licenseeId: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  beforeAll(async () => {
    await register('admin@rights.test').expect(201);
    admin = await login('admin@rights.test');
    await register('viewer@rights.test', 'viewer', admin).expect(201);
    viewer = await login('viewer@rights.test');
    const licensee = await api
      .post('/api/v1/licensees')
      .set(bearer(admin))
      .send({ name: 'Orchard Media' })
      .expect(201);
    licenseeId = licensee.body.data.id;
  }, 20000);

  async function sample() {
    const title = await api
      .post('/api/v1/titles')
      .set(bearer(admin))
      .send({ name: 'Autumn Signs', type: 'film', releaseYear: 2025 })
      .expect(201);
    return {
      titleId: String(title.body.data.id),
      licenseeId,
      territory: 'us',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      exclusive: true,
      royaltyPercent: '12.50',
    };
  }

  it('creates, lists, reads, updates and deletes a right', async () => {
    const data = await sample();
    const created = await api
      .post(path)
      .set(bearer(admin))
      .send(data)
      .expect(201);
    const id = created.body.data.id;
    const url = `${path}/${id}`;
    expect(created.body.data).toMatchObject({
      id,
      titleName: 'Autumn Signs',
      territory: 'US',
      royaltyPercent: '12.50',
    });
    const list = await api
      .get(path)
      .set(bearer(viewer))
      .query({
        titleId: data.titleId,
        territory: 'US',
        activeOn: data.endDate,
        sortBy: 'royaltyPercent',
        sortOrder: 'desc',
        exclusive: true,
        pageSize: 1,
      })
      .expect(200);
    expect(list.body).toMatchObject({
      data: [created.body.data],
      pagination: { total: 1 },
    });
    await api.get(url).set(bearer(viewer)).expect(200);
    await api.put(url).set(bearer(viewer)).send(data).expect(403);
    const updated = await api
      .put(url)
      .set(bearer(admin))
      .send({ ...data, royaltyPercent: 15 })
      .expect(200);
    expect(updated.body.data.royaltyPercent).toBe('15.00');
    await api.delete(url).set(bearer(viewer)).expect(403);
    await api.delete(url).set(bearer(admin)).expect(204);
    await api.get(url).set(bearer(viewer)).expect(404);
    await api.put(url).set(bearer(admin)).send(data).expect(404);
    await api.delete(url).set(bearer(admin)).expect(404);
  });

  it('names the conflict when WORLD overlaps a country on the end date', async () => {
    const data = await sample();
    const first = await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, territory: 'WORLD' })
      .expect(201);
    const conflict = await api
      .post(path)
      .set(bearer(admin))
      .send({
        ...data,
        startDate: data.endDate,
        endDate: '2026-02-28',
        exclusive: false,
      })
      .expect(409);
    expect(conflict.body.error).toMatchObject({
      code: 'RIGHT_OVERLAP',
      message: expect.stringContaining('Orchard Media'),
      details: { conflictingRightId: first.body.data.id, territory: 'WORLD' },
    });
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, startDate: '2026-02-01', endDate: '2026-02-28' })
      .expect(201);
  });

  it('permits non-exclusive rights and rejects an update that would make them conflict', async () => {
    const data = { ...(await sample()), exclusive: false };
    const first = await api
      .post(path)
      .set(bearer(admin))
      .send(data)
      .expect(201);
    const second = await api
      .post(path)
      .set(bearer(admin))
      .send(data)
      .expect(201);
    const result = await api
      .put(`${path}/${second.body.data.id}`)
      .set(bearer(admin))
      .send({ ...data, exclusive: true })
      .expect(409);
    expect(result.body.error.details.conflictingRightId).toBe(
      first.body.data.id,
    );
  });

  it('serializes simultaneous exclusive rights for the same title', async () => {
    const data = await sample();
    const results = await Promise.all([
      api.post(path).set(bearer(admin)).send(data),
      api
        .post(path)
        .set(bearer(admin))
        .send({ ...data, territory: 'WORLD' }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
  });

  it('validates dates, country codes, percentages, foreign keys, and authorization', async () => {
    const data = await sample();
    await api.post(path).set(bearer(viewer)).send(data).expect(403);
    await api.get(path).expect(401);
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, territory: 'ZZ' })
      .expect(422);
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, startDate: data.endDate })
      .expect(422);
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, royaltyPercent: '3.141' })
      .expect(422);
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, titleId: randomUUID() })
      .expect(404);
    await api
      .post(path)
      .set(bearer(admin))
      .send({ ...data, licenseeId: randomUUID() })
      .expect(409);
  });
});
