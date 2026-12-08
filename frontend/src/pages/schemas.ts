import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter a name.').max(150);
const id = z.string().uuid('Choose a record.');
const date = z.string().date('Enter a valid date.');
const decimal = (digits: number) =>
  z
    .string()
    .trim()
    .regex(
      new RegExp(`^\\d{1,${digits}}(?:\\.\\d{1,2})?$`),
      'Enter a non-negative number with up to two decimal places.',
    );
export const percent = decimal(3).refine(
  (value) => Number(value) <= 100,
  'Use a value between 0 and 100.',
);
export const titleSchema = z.object({
  name,
  type: z.enum(['film', 'song', 'show'], { message: 'Choose a format.' }),
  releaseYear: z
    .string()
    .regex(/^\d{4}$/, 'Enter a four-digit year.')
    .transform(Number)
    .pipe(z.number().int().min(1800).max(2200)),
});
export const holderSchema = z.object({
  name,
  email: z.string().trim().email('Enter a valid email address.').max(254),
});
export const licenseeSchema = z.object({ name });
export const rightSchema = z
  .object({
    titleId: id,
    licenseeId: id,
    territory: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(WORLD|[A-Z]{2})$/, 'Use WORLD or a two-letter country code.'),
    startDate: date,
    endDate: date,
    exclusive: z.boolean(),
    royaltyPercent: percent,
  })
  .refine(({ startDate, endDate }) => endDate > startDate, {
    path: ['endDate'],
    message: 'End date must be after start date.',
  });
export const saleSchema = z
  .object({
    titleId: id,
    rightId: id,
    periodStart: date,
    periodEnd: date,
    grossRevenue: decimal(10),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Use a three-letter currency code.'),
  })
  .refine(({ periodStart, periodEnd }) => periodEnd >= periodStart, {
    path: ['periodEnd'],
    message: 'Period end must be on or after period start.',
  });

export const shareSchema = z
  .object({
    shares: z
      .array(z.object({ rightsHolderId: id, sharePercent: percent }))
      .min(1, 'Add at least one rights holder.')
      .max(100),
  })
  .superRefine(({ shares }, ctx) => {
    if (
      new Set(shares.map((share) => share.rightsHolderId)).size !==
      shares.length
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each rights holder can appear only once.',
        path: ['shares'],
      });
    }
    if (
      shares.reduce(
        (sum, share) => sum + Math.round(Number(share.sharePercent) * 100),
        0,
      ) !== 10000
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Shares must total exactly 100%.',
        path: ['shares'],
      });
    }
  });
