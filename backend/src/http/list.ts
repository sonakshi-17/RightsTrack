import type { Pool } from 'pg';
import { z } from 'zod';

export const idSchema = z
  .string()
  .uuid()
  .transform((id) => id.toLowerCase());
export const idParams = z.object({ id: idSchema });
export const listParams = z
  .object({
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
    sortBy: z.string().optional(),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
    q: z.string().trim().max(150).optional(),
  })
  .strict();

export type ListParams = z.infer<typeof listParams>;
type Page<T> = {
  data: T[];
  pagination: { page: number; pageSize: number; total: number };
};

export async function queryPage<T>(
  pool: Pool,
  query: ListParams,
  selection: string,
  filters: unknown[],
  order: Readonly<Record<string, string>>,
  defaultSort: string,
  omitColumns: string[] = [],
): Promise<Page<T>> {
  // The SQL fragments and column maps come from repositories. All input values are bound.
  const sort = order[query.sortBy ?? defaultSort];
  if (!sort) throw new Error('List endpoint is missing an allowed sort column');
  const direction = query.sortOrder === 'desc' ? 'DESC' : 'ASC';
  const limit = filters.length + 1;
  const offset = (query.page - 1) * query.pageSize;
  const result = await pool.query<{ total: number; data: T[] }>(
    `WITH filtered AS (${selection})
     SELECT (SELECT count(*)::int FROM filtered) AS total,
       ARRAY(SELECT to_jsonb(item) - $${limit + 2}::text[] FROM (
         SELECT * FROM filtered ORDER BY ${sort} ${direction}, id ASC LIMIT $${limit} OFFSET $${limit + 1}
       ) item) AS data`,
    [...filters, query.pageSize, offset, omitColumns],
  );
  const { data, total } = result.rows[0]!;
  return {
    data,
    pagination: { page: query.page, pageSize: query.pageSize, total },
  };
}
