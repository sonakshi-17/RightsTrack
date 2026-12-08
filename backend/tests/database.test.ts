import { randomUUID } from 'node:crypto';
import '../src/config/env';
import { migrate } from '../src/db/migrate';
import { createPool, transaction } from '../src/db/pool';

const url = process.env.TEST_DATABASE_URL;
const postgres = url ? describe : describe.skip;

postgres('PostgreSQL migrations and constraints', () => {
  const pool = createPool(url ?? 'postgresql://localhost/unused');

  beforeAll(async () => {
    await migrate(url ?? '');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('applies the initial schema and can reapply the migration command', async () => {
    await migrate(url ?? '');
    const result = await pool.query<{ tables: number }>(
      `SELECT count(*)::integer AS tables FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [
        [
          'users',
          'titles',
          'rights_holders',
          'licensees',
          'rights',
          'title_rights_holders',
          'sales_entries',
          'royalty_statements',
        ],
      ],
    );
    expect(result.rows[0]?.tables).toBe(8);
  });

  it('rolls back writes after a database constraint failure', async () => {
    const id = randomUUID();
    await expect(
      transaction(pool, async (client) => {
        await client.query(
          'INSERT INTO titles (id,name,type,release_year) VALUES ($1,$2,$3,$4)',
          [id, 'Rollback check', 'film', 2025],
        );
        await client.query(
          'INSERT INTO titles (name,type,release_year) VALUES ($1,$2,$3)',
          ['Invalid type', 'book', 2025],
        );
      }),
    ).rejects.toMatchObject({ code: '23514' });
    expect(
      (await pool.query('SELECT id FROM titles WHERE id = $1', [id])).rowCount,
    ).toBe(0);
  });
});

it('requires a PostgreSQL URL for migrations', async () => {
  await expect(migrate('https://example.test/database')).rejects.toThrow(
    'Expected a PostgreSQL connection URL',
  );
});
