import { z } from 'zod';
import { moneySchema } from '../http/decimal';
import { idSchema, listParams } from '../http/list';
import { dateSchema } from '../rights/rights-schema';

const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Use a three-letter currency code.');
export const saleBody = z
  .object({
    titleId: idSchema,
    rightId: idSchema,
    periodStart: dateSchema,
    periodEnd: dateSchema,
    grossRevenue: moneySchema,
    currency,
  })
  .strict()
  .refine((value) => value.periodEnd >= value.periodStart, {
    path: ['periodEnd'],
    message: 'Period end must be on or after period start.',
  });

const range = {
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  titleId: idSchema.optional(),
  currency: currency.optional(),
};
function validRange(query: { from?: string; to?: string }) {
  return !query.from || !query.to || query.from <= query.to;
}
const rangeIssue = {
  path: ['to'],
  message: 'End date must be on or after start date.',
};

export const salesQuery = listParams
  .extend({
    ...range,
    rightId: idSchema.optional(),
    sortBy: z
      .enum([
        'titleName',
        'periodStart',
        'periodEnd',
        'grossRevenue',
        'currency',
        'royaltyTotal',
        'createdAt',
      ])
      .optional(),
  })
  .refine(validRange, rangeIssue);

export const reportQuery = listParams
  .extend({
    ...range,
    rightsHolderId: idSchema.optional(),
    sortBy: z
      .enum([
        'titleName',
        'rightsHolderName',
        'currency',
        'amountDue',
        'salesCount',
      ])
      .optional(),
  })
  .refine(validRange, rangeIssue);

export type SaleInput = z.infer<typeof saleBody>;
export type SalesQuery = z.infer<typeof salesQuery>;
export type ReportQuery = z.infer<typeof reportQuery>;
