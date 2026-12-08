import { randomUUID } from 'node:crypto';
import { describePostgres, testFixture } from './support/postgres';

describePostgres('sales and royalties API', () => {
  const { api, pool, login, register } = testFixture();
  const sales = '/api/v1/sales-entries';
  const report = '/api/v1/reports/royalties';
  let admin: string;
  let viewer: string;
  let holders: string[];
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const today = new Date().toISOString().slice(0, 10);
  const from = `${today.slice(0, 4)}-01-01`;
  const to = `${today.slice(0, 4)}-12-31`;

  beforeAll(async () => {
    await register('admin@royalties.test').expect(201);
    admin = await login('admin@royalties.test');
    await register('viewer@royalties.test', 'viewer', admin).expect(201);
    viewer = await login('viewer@royalties.test');
    holders = await Promise.all(
      ['Maya', 'Ellis'].map(async (name) => {
        const response = await api
          .post('/api/v1/rights-holders')
          .set(auth(admin))
          .send({ name, email: `${name}@example.test` })
          .expect(201);
        return String(response.body.data.id);
      }),
    );
  }, 20000);

  async function sample(name: string, withShares = true) {
    const title = await api
      .post('/api/v1/titles')
      .set(auth(admin))
      .send({ name, type: 'film', releaseYear: 2025 })
      .expect(201);
    const licensee = await api
      .post('/api/v1/licensees')
      .set(auth(admin))
      .send({ name: 'Framehouse' })
      .expect(201);
    const titleId = String(title.body.data.id);
    if (withShares) {
      await api
        .put(`/api/v1/titles/${titleId}/rights-holders`)
        .set(auth(admin))
        .send({
          shares: holders.map((rightsHolderId) => ({
            rightsHolderId,
            sharePercent: 50,
          })),
        })
        .expect(200);
    }
    const right = {
      titleId,
      licenseeId: String(licensee.body.data.id),
      territory: 'WORLD',
      startDate: from,
      endDate: to,
      exclusive: true,
      royaltyPercent: '12.50',
    };
    const result = await api
      .post('/api/v1/rights')
      .set(auth(admin))
      .send(right)
      .expect(201);
    const data = {
      titleId,
      rightId: String(result.body.data.id),
      periodStart: today,
      periodEnd: today,
      grossRevenue: '100.04',
      currency: 'USD',
    };
    return { right, data };
  }

  it('records a sale and atomic cent-preserving statements', async () => {
    const { data } = await sample('Harbour Lights');
    const response = await api
      .post(sales)
      .set(auth(admin))
      .send(data)
      .expect(201);
    expect(response.body.data).toMatchObject({
      ...data,
      royaltyTotal: '12.51',
    });
    const ordered = [...holders].sort();
    expect(response.body.data.statements).toEqual([
      { rightsHolderId: ordered[0], amountDue: '6.26' },
      { rightsHolderId: ordered[1], amountDue: '6.25' },
    ]);
    const list = await api
      .get(sales)
      .set(auth(viewer))
      .query({
        titleId: data.titleId,
        from: today,
        to: today,
        pageSize: 1,
        sortBy: 'grossRevenue',
      })
      .expect(200);
    expect(list.body).toMatchObject({
      data: [{ royaltyTotal: '12.51', statementCount: 2 }],
      pagination: { total: 1 },
    });
  });

  it('accepts sales on the inclusive start and end dates', async () => {
    const { data } = await sample('Boundary Sales');
    const response = await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, periodStart: from, periodEnd: to })
      .expect(201);
    expect(response.body.data.periodEnd).toBe(to);
  });

  it('rejects sales outside the active period, a mismatched right, and nonexistent records', async () => {
    const { data } = await sample('Invalid Sales');
    const earlier = `${Number(from.slice(0, 4)) - 1}-12-31`;
    const outside = await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, periodStart: earlier })
      .expect(422);
    expect(outside.body.error.code).toBe('SALE_OUTSIDE_RIGHT');
    const unrelated = await sample('Other Title');
    const mismatch = await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, titleId: unrelated.data.titleId })
      .expect(422);
    expect(mismatch.body.error.code).toBe('RIGHT_TITLE_MISMATCH');
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, rightId: randomUUID() })
      .expect(404);
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, titleId: randomUUID() })
      .expect(404);
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, grossRevenue: '10000000000' })
      .expect(422);
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, periodEnd: earlier })
      .expect(422);
  });

  it('requires a complete split before writing a sale', async () => {
    const { data } = await sample('Missing Holders', false);
    const invalid = await api
      .post(sales)
      .set(auth(admin))
      .send(data)
      .expect(422);
    expect(invalid.body.error.code).toBe('INVALID_SHARE_TOTAL');
    const result = await pool.query(
      'SELECT id FROM sales_entries WHERE title_id = $1',
      [data.titleId],
    );
    expect(result.rowCount).toBe(0);
  });

  it('rolls back the sales entry if the statement insert fails', async () => {
    const { data } = await sample('Atomic Sales');
    await pool.query(
      'ALTER TABLE royalty_statements ADD CONSTRAINT test_small_amount CHECK (amount_due < 1) NOT VALID',
    );
    try {
      await api.post(sales).set(auth(admin)).send(data).expect(422);
      const result = await pool.query(
        'SELECT id FROM sales_entries WHERE title_id = $1',
        [data.titleId],
      );
      expect(result.rowCount).toBe(0);
    } finally {
      await pool.query(
        'ALTER TABLE royalty_statements DROP CONSTRAINT test_small_amount',
      );
    }
  });

  it('groups reports by holder, title and currency and sorts numeric amounts', async () => {
    const { data } = await sample('Paper Planes');
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, grossRevenue: '160.00' })
      .expect(201);
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, grossRevenue: '1440.00' })
      .expect(201);
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, currency: 'EUR', grossRevenue: '128.00' })
      .expect(201);
    const query = {
      titleId: data.titleId,
      rightsHolderId: holders[0],
      from: today,
      to: today,
      sortBy: 'amountDue',
      sortOrder: 'desc',
      pageSize: 1,
    };
    const first = await api
      .get(report)
      .set(auth(viewer))
      .query(query)
      .expect(200);
    expect(first.body).toMatchObject({
      data: [{ currency: 'USD', amountDue: '100.00', salesCount: 2 }],
      pagination: { total: 2 },
    });
    const second = await api
      .get(report)
      .set(auth(viewer))
      .query({ ...query, page: 2 })
      .expect(200);
    expect(second.body.data[0]).toMatchObject({
      currency: 'EUR',
      amountDue: '8.00',
      salesCount: 1,
    });
    const empty = await api
      .get(report)
      .set(auth(viewer))
      .query({ ...query, from: from, to: '1900-01-01' })
      .expect(422);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('protects historical sales while retaining reads and role permissions', async () => {
    const { right, data } = await sample('Historical Sales');
    await api.post(sales).set(auth(viewer)).send(data).expect(403);
    await api.post(sales).set(auth(admin)).send(data).expect(201);
    const rightPath = `/api/v1/rights/${data.rightId}`;
    const future = Number(to.slice(0, 4)) + 1;
    const conflict = await api
      .put(rightPath)
      .set(auth(admin))
      .send({
        ...right,
        startDate: `${future}-01-01`,
        endDate: `${future}-12-31`,
      })
      .expect(409);
    expect(conflict.body.error.code).toBe('RIGHT_HAS_SALES');
    await api
      .put(rightPath)
      .set(auth(admin))
      .send({ ...right, royaltyPercent: 90 })
      .expect(200);
    const history = await api
      .get(sales)
      .set(auth(viewer))
      .query({ rightId: data.rightId })
      .expect(200);
    expect(history.body.data[0].royaltyTotal).toBe('12.51');
    await api.delete(rightPath).set(auth(admin)).expect(409);
    await api.get(report).expect(401);
  });

  it('summarizes titles, active rights, and current-month royalty totals by currency', async () => {
    const { data } = await sample('Dashboard Sales');
    await api
      .post(sales)
      .set(auth(admin))
      .send({ ...data, currency: 'INR', grossRevenue: '800.00' })
      .expect(201);
    const summary = await api
      .get('/api/v1/dashboard')
      .set(auth(viewer))
      .expect(200);
    expect(summary.body.data).toMatchObject({
      totalTitles: expect.any(Number),
      activeRights: expect.any(Number),
      royaltiesDue: expect.arrayContaining([
        { currency: 'INR', amountDue: '100.00' },
      ]),
      period: { from: `${today.slice(0, 7)}-01`, to: expect.any(String) },
    });
  });
});
