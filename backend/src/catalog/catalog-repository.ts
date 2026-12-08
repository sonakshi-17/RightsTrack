import type { Pool, PoolClient } from 'pg';
import type { z } from 'zod';
import { queryPage, type ListParams } from '../http/list';
import type {
  holderBody,
  holderQuery,
  licenseeBody,
  licenseeQuery,
  Shares,
  titleBody,
  titleQuery,
} from './catalog-schema';

type Row = { id: string; name: string };
type Spec<Body, Query> = {
  projection: string;
  table: string;
  columns: string;
  assignments: string;
  filter: string;
  values: (body: Body) => unknown[];
  filters: (query: Query) => unknown[];
  sort: Record<string, string>;
};

function catalogRepository<Body, Query extends ListParams>(
  pool: Pool,
  spec: Spec<Body, Query>,
) {
  const selection = `SELECT ${spec.projection} FROM ${spec.table}`;
  return {
    list: (query: Query) =>
      queryPage<Row>(
        pool,
        query,
        `${selection} WHERE ${spec.filter}`,
        spec.filters(query),
        spec.sort,
        'name',
      ),
    async get(id: string) {
      const { rows } = await pool.query<Row>(`${selection} WHERE id = $1`, [
        id,
      ]);
      return rows[0];
    },
    async create(body: Body) {
      const values = spec.values(body);
      const slots = values.map((_, index) => `$${index + 1}`).join(', ');
      const { rows } = await pool.query<Row>(
        `INSERT INTO ${spec.table} (${spec.columns}) VALUES (${slots}) RETURNING ${spec.projection}`,
        values,
      );
      return rows[0]!;
    },
    async update(id: string, body: Body) {
      const { rows } = await pool.query<Row>(
        `UPDATE ${spec.table} SET ${spec.assignments} WHERE id = $1 RETURNING ${spec.projection}`,
        [id, ...spec.values(body)],
      );
      return rows[0];
    },
    async remove(id: string) {
      const result = await pool.query(
        `DELETE FROM ${spec.table} WHERE id = $1`,
        [id],
      );
      return result.rowCount === 1;
    },
  };
}

const nameFilter = '($1::text IS NULL OR strpos(lower(name), lower($1)) > 0)';
export const titleRepository = (pool: Pool) =>
  catalogRepository<z.infer<typeof titleBody>, z.infer<typeof titleQuery>>(
    pool,
    {
      table: 'titles',
      projection:
        'id, name, type, release_year AS "releaseYear", created_at AS "createdAt"',
      columns: 'name, type, release_year',
      assignments: 'name = $2, type = $3, release_year = $4',
      filter: `${nameFilter} AND ($2::text IS NULL OR type = $2) AND ($3::int IS NULL OR release_year = $3)`,
      values: (body) => [body.name, body.type, body.releaseYear],
      filters: (query) => [query.q, query.type, query.releaseYear],
      sort: {
        name: 'name',
        type: 'type',
        releaseYear: '"releaseYear"',
        createdAt: '"createdAt"',
      },
    },
  );

export const holderRepository = (pool: Pool) =>
  catalogRepository<z.infer<typeof holderBody>, z.infer<typeof holderQuery>>(
    pool,
    {
      table: 'rights_holders',
      projection: 'id, name, email',
      columns: 'name, email',
      assignments: 'name = $2, email = $3',
      filter: `(${nameFilter} OR strpos(email, lower($1)) > 0) AND ($2::text IS NULL OR email = $2)`,
      values: (body) => [body.name, body.email],
      filters: (query) => [query.q, query.email],
      sort: { name: 'name', email: 'email' },
    },
  );

export const licenseeRepository = (pool: Pool) =>
  catalogRepository<
    z.infer<typeof licenseeBody>,
    z.infer<typeof licenseeQuery>
  >(pool, {
    table: 'licensees',
    projection: 'id, name',
    columns: 'name',
    assignments: 'name = $2',
    filter: nameFilter,
    values: (body) => [body.name],
    filters: (query) => [query.q],
    sort: { name: 'name' },
  });

export async function lockTitles(client: PoolClient, ids: string[]) {
  const result = await client.query(
    'SELECT id FROM titles WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [ids],
  );
  return result.rowCount === new Set(ids).size;
}

export async function readShares(db: Pool | PoolClient, titleId: string) {
  const { rows } = await db.query<Shares[number] & { name: string }>(
    `SELECT rights_holder_id AS "rightsHolderId", share_percent AS "sharePercent", h.name
     FROM title_rights_holders s JOIN rights_holders h ON h.id = s.rights_holder_id
     WHERE s.title_id = $1 ORDER BY s.rights_holder_id`,
    [titleId],
  );
  return rows;
}

export async function replaceShares(
  client: PoolClient,
  titleId: string,
  shares: Shares,
) {
  await client.query('DELETE FROM title_rights_holders WHERE title_id = $1', [
    titleId,
  ]);
  await client.query(
    `INSERT INTO title_rights_holders (title_id, rights_holder_id, share_percent)
     SELECT $1, holder, share FROM unnest($2::uuid[], $3::numeric[]) AS splits(holder, share)`,
    [
      titleId,
      shares.map((share) => share.rightsHolderId),
      shares.map((share) => share.sharePercent),
    ],
  );
}
