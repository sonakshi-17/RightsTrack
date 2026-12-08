import { z } from 'zod';
import { percentSchema } from '../http/decimal';
import { idSchema, listParams } from '../http/list';

const name = z.string().trim().min(1).max(150);
const year = z.number().int().min(1800).max(2200);
const type = z.enum(['film', 'song', 'show']);
const email = z.string().trim().toLowerCase().email().max(254);
export const titleBody = z.object({ name, type, releaseYear: year }).strict();
export const holderBody = z.object({ name, email }).strict();
export const licenseeBody = z.object({ name }).strict();

export const titleQuery = listParams.extend({
  sortBy: z.enum(['name', 'type', 'releaseYear', 'createdAt']).optional(),
  type: type.optional(),
  releaseYear: z.coerce.number().int().min(1800).max(2200).optional(),
});
export const holderQuery = listParams.extend({
  sortBy: z.enum(['name', 'email']).optional(),
  email: email.optional(),
});
export const licenseeQuery = listParams.extend({
  sortBy: z.literal('name').optional(),
});

export const sharesBody = z
  .object({
    shares: z
      .array(
        z
          .object({
            rightsHolderId: idSchema.transform((id) => id.toLowerCase()),
            sharePercent: percentSchema,
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export type Shares = z.infer<typeof sharesBody>['shares'];
