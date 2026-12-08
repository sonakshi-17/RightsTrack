import type { Pool, PoolClient } from 'pg';
import { queryPage } from '../http/list';
import type { RightInput, RightQuery } from './rights-schema';

export type Right = RightInput & {
  id: string;
  titleName: string;
  licenseeName: string;
  createdAt: string;
};

const projection = `r.id, r.title_id AS "titleId", t.name AS "titleName", r.licensee_id AS "licenseeId",
  l.name AS "licenseeName", r.territory, r.start_date::text AS "startDate", r.end_date::text AS "endDate",
  r.exclusive, r.royalty_percent::text AS "royaltyPercent",
  to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;
const selection = `SELECT ${projection}, r.royalty_percent
  FROM rights r JOIN titles t ON t.id = r.title_id JOIN licensees l ON l.id = r.licensee_id`;
const sort = {
  titleName: '"titleName"',
  licenseeName: '"licenseeName"',
  territory: 'territory',
  startDate: '"startDate"',
  endDate: '"endDate"',
  exclusive: 'exclusive',
  royaltyPercent: 'royalty_percent',
  createdAt: '"createdAt"',
};

async function fetchRight(db: Pool | PoolClient, id: string, lock = false) {
  const { rows } = await db.query<Right>(
    `SELECT ${projection} FROM rights r JOIN titles t ON t.id = r.title_id
     JOIN licensees l ON l.id = r.licensee_id WHERE r.id = $1 ${lock ? 'FOR UPDATE OF r' : ''}`,
    [id],
  );
  return rows[0];
}

const values = (data: RightInput) => [
  data.titleId,
  data.licenseeId,
  data.territory,
  data.startDate,
  data.endDate,
  data.exclusive,
  data.royaltyPercent,
];

export function rightsRepository(pool: Pool) {
  return {
    list(query: RightQuery) {
      return queryPage<Right>(
        pool,
        query,
        `${selection}
         WHERE ($1::text IS NULL OR strpos(lower(t.name), lower($1)) > 0
           OR strpos(lower(l.name), lower($1)) > 0 OR strpos(lower(r.territory), lower($1)) > 0)
           AND ($2::uuid IS NULL OR r.title_id = $2)
           AND ($3::uuid IS NULL OR r.licensee_id = $3)
           AND ($4::text IS NULL OR r.territory = $4)
           AND ($5::boolean IS NULL OR r.exclusive = $5)
           AND ($6::date IS NULL OR $6 BETWEEN r.start_date AND r.end_date)`,
        [
          query.q,
          query.titleId,
          query.licenseeId,
          query.territory,
          query.exclusive,
          query.activeOn,
        ],
        sort,
        'startDate',
        ['royalty_percent'],
      );
    },
    get: (id: string) => fetchRight(pool, id),
    lock: (client: PoolClient, id: string) => fetchRight(client, id, true),
    async candidates(client: PoolClient, proposed: RightInput) {
      // Narrow the candidate set using the overlap index before applying the domain rule.
      const { rows } = await client.query<Right>(
        `SELECT ${projection} FROM rights r JOIN titles t ON t.id = r.title_id
         JOIN licensees l ON l.id = r.licensee_id
         WHERE r.title_id = $1 AND (r.territory = $2 OR r.territory = 'WORLD' OR $2 = 'WORLD')
         AND r.start_date <= $4 AND r.end_date >= $3 ORDER BY r.start_date, r.id`,
        [
          proposed.titleId,
          proposed.territory,
          proposed.startDate,
          proposed.endDate,
        ],
      );
      return rows;
    },
    async create(client: PoolClient, data: RightInput) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO rights (title_id, licensee_id, territory, start_date, end_date, exclusive, royalty_percent)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        values(data),
      );
      return (await fetchRight(client, rows[0]!.id))!;
    },
    async update(client: PoolClient, id: string, data: RightInput) {
      await client.query(
        `UPDATE rights SET title_id = $2, licensee_id = $3, territory = $4, start_date = $5,
         end_date = $6, exclusive = $7, royalty_percent = $8 WHERE id = $1`,
        [id, ...values(data)],
      );
      return (await fetchRight(client, id))!;
    },
    async hasIncompatibleSales(
      client: PoolClient,
      id: string,
      proposed: RightInput,
    ) {
      const result = await client.query(
        `SELECT 1 FROM sales_entries WHERE right_id = $1
         AND (title_id <> $2 OR period_start < $3 OR period_end > $4) LIMIT 1`,
        [id, proposed.titleId, proposed.startDate, proposed.endDate],
      );
      return result.rowCount === 1;
    },
    async remove(id: string) {
      return (
        (await pool.query('DELETE FROM rights WHERE id = $1', [id]))
          .rowCount === 1
      );
    },
  };
}
