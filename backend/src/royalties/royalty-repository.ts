import type { Pool, PoolClient } from 'pg';
import { queryPage } from '../http/list';
import type { ReportQuery, SaleInput, SalesQuery } from './royalty-schema';

type Sale = SaleInput & { id: string; createdAt: string };
export type Allocation = { rightsHolderId: string; amountDue: string };

export async function insertAllocations(
  client: PoolClient,
  saleId: string,
  rows: readonly Allocation[],
) {
  await client.query(
    `INSERT INTO royalty_statements (sales_entry_id, rights_holder_id, amount_due)
     SELECT $1, holder, amount FROM unnest($2::uuid[], $3::numeric[]) AS splits(holder, amount)`,
    [
      saleId,
      rows.map((row) => row.rightsHolderId),
      rows.map((row) => row.amountDue),
    ],
  );
}

type SaleListRow = Sale & {
  titleName: string;
  territory: string;
  royaltyTotal: string;
  statementCount: number;
};
type ReportRow = {
  id: string;
  titleId: string;
  titleName: string;
  rightsHolderId: string;
  rightsHolderName: string;
  currency: string;
  amountDue: string;
  salesCount: number;
};

const saleProjection = `s.id, s.title_id AS "titleId", s.right_id AS "rightId",
  s.period_start::text AS "periodStart", s.period_end::text AS "periodEnd",
  s.gross_revenue::text AS "grossRevenue", s.currency,
  to_char(s.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;
const saleSort = {
  titleName: '"titleName"',
  periodStart: '"periodStart"',
  periodEnd: '"periodEnd"',
  grossRevenue: 'gross_amount',
  currency: 'currency',
  royaltyTotal: 'royalty_amount',
  createdAt: '"createdAt"',
};
const reportSort = {
  titleName: '"titleName"',
  rightsHolderName: '"rightsHolderName"',
  currency: 'currency',
  amountDue: 'total_amount',
  salesCount: '"salesCount"',
};

export function royaltyRepository(pool: Pool) {
  return {
    async insertSale(client: PoolClient, data: SaleInput) {
      const { rows } = await client.query<Sale>(
        `INSERT INTO sales_entries AS s (title_id, right_id, period_start, period_end, gross_revenue, currency)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${saleProjection}`,
        [
          data.titleId,
          data.rightId,
          data.periodStart,
          data.periodEnd,
          data.grossRevenue,
          data.currency,
        ],
      );
      return rows[0]!;
    },
    list(query: SalesQuery) {
      return queryPage<SaleListRow>(
        pool,
        query,
        `SELECT ${saleProjection}, t.name AS "titleName", r.territory,
         s.gross_revenue AS gross_amount, totals.royalty_amount, totals.royalty_amount::text AS "royaltyTotal",
         totals.statement_count AS "statementCount"
         FROM sales_entries s JOIN titles t ON t.id = s.title_id JOIN rights r ON r.id = s.right_id
         CROSS JOIN LATERAL (
           SELECT COALESCE(sum(rs.amount_due), 0.00) AS royalty_amount, count(*)::int AS statement_count
           FROM royalty_statements rs WHERE rs.sales_entry_id = s.id
         ) totals
         WHERE ($1::text IS NULL OR strpos(lower(t.name), lower($1)) > 0 OR strpos(lower(r.territory), lower($1)) > 0)
         AND ($2::date IS NULL OR s.period_end >= $2) AND ($3::date IS NULL OR s.period_end <= $3)
         AND ($4::uuid IS NULL OR s.title_id = $4) AND ($5::uuid IS NULL OR s.right_id = $5)
         AND ($6::text IS NULL OR s.currency = $6)`,
        [
          query.q,
          query.from,
          query.to,
          query.titleId,
          query.rightId,
          query.currency,
        ],
        saleSort,
        'periodEnd',
        ['gross_amount', 'royalty_amount'],
      );
    },
    report(query: ReportQuery) {
      return queryPage<ReportRow>(
        pool,
        query,
        `SELECT concat(h.id, ':', t.id, ':', s.currency) AS id, h.id AS "rightsHolderId", h.name AS "rightsHolderName",
         t.id AS "titleId", t.name AS "titleName", s.currency,
         sum(rs.amount_due)::text AS "amountDue", sum(rs.amount_due) AS total_amount, count(*)::int AS "salesCount"
         FROM royalty_statements rs JOIN sales_entries s ON s.id = rs.sales_entry_id
         JOIN titles t ON t.id = s.title_id JOIN rights_holders h ON h.id = rs.rights_holder_id
         WHERE ($1::date IS NULL OR s.period_end >= $1) AND ($2::date IS NULL OR s.period_end <= $2)
         AND ($3::uuid IS NULL OR h.id = $3) AND ($4::uuid IS NULL OR t.id = $4)
         AND ($5::text IS NULL OR s.currency = $5)
         AND ($6::text IS NULL OR strpos(lower(h.name), lower($6)) > 0 OR strpos(lower(t.name), lower($6)) > 0)
         GROUP BY h.id, t.id, s.currency`,
        [
          query.from,
          query.to,
          query.rightsHolderId,
          query.titleId,
          query.currency,
          query.q,
        ],
        reportSort,
        'rightsHolderName',
        ['total_amount'],
      );
    },
    async dashboard(today: string, from: string, to: string) {
      const { rows } = await pool.query<{
        totalTitles: number;
        activeRights: number;
        royaltiesDue: { currency: string; amountDue: string }[];
      }>(
        `SELECT (SELECT count(*)::int FROM titles) AS "totalTitles",
         (SELECT count(*)::int FROM rights WHERE $1::date BETWEEN start_date AND end_date) AS "activeRights",
         ARRAY(SELECT row_to_json(totals) FROM (
           SELECT s.currency, sum(rs.amount_due)::text AS "amountDue"
           FROM royalty_statements rs JOIN sales_entries s ON s.id = rs.sales_entry_id
           WHERE s.period_end BETWEEN $2 AND $3 GROUP BY s.currency ORDER BY s.currency
         ) totals) AS "royaltiesDue"`,
        [today, from, to],
      );
      return rows[0]!;
    },
  };
}
