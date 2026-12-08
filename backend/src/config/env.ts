import { resolve } from 'node:path';
import { config } from 'dotenv';
import { z } from 'zod';

config({ path: resolve(__dirname, '../../../.env') });

export const databaseUrlSchema = z
  .string()
  .url()
  .refine((url) => {
    return ['postgres:', 'postgresql:'].includes(new URL(url).protocol);
  }, 'Expected a PostgreSQL connection URL');
