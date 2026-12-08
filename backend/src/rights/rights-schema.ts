import countries from 'i18n-iso-countries';
import { z } from 'zod';
import { percentSchema } from '../http/decimal';
import { idSchema, listParams } from '../http/list';

export const dateSchema = z.string().date();
export const territorySchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (value) =>
      value === 'WORLD' ||
      (/^[A-Z]{2}$/.test(value) && countries.isValid(value)),
    'Use WORLD or an ISO alpha-2 country code.',
  );
export const rightBody = z
  .object({
    titleId: idSchema,
    licenseeId: idSchema,
    territory: territorySchema,
    startDate: dateSchema,
    endDate: dateSchema,
    exclusive: z.boolean(),
    royaltyPercent: percentSchema,
  })
  .strict()
  .refine((data) => data.endDate > data.startDate, {
    path: ['endDate'],
    message: 'End date must be after start date.',
  });

const booleanParam = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');
export const rightQuery = listParams.extend({
  sortBy: z
    .enum([
      'titleName',
      'licenseeName',
      'territory',
      'startDate',
      'endDate',
      'exclusive',
      'royaltyPercent',
      'createdAt',
    ])
    .optional(),
  titleId: idSchema.optional(),
  licenseeId: idSchema.optional(),
  territory: territorySchema.optional(),
  exclusive: booleanParam.optional(),
  activeOn: dateSchema.optional(),
});
export type RightInput = z.infer<typeof rightBody>;
export type RightQuery = z.infer<typeof rightQuery>;
