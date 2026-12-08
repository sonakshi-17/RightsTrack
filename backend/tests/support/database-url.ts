import { databaseUrlSchema } from '../../src/config/env';

export function testDatabaseUrl() {
  const result = databaseUrlSchema.safeParse(process.env.TEST_DATABASE_URL);
  if (!result.success) {
    throw new Error(
      'Set TEST_DATABASE_URL to a dedicated PostgreSQL 16 database, or run npm run test:unit.',
    );
  }
  if (result.data === process.env.DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL must point to a separate disposable database.',
    );
  }
  return result.data;
}
