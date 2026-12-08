import { resolve } from 'node:path';
import { runner } from 'node-pg-migrate';
import { databaseUrlSchema } from '../config/env';

export async function migrate(
  databaseUrl: string,
  direction: 'up' | 'down' = 'up',
  schema?: string,
) {
  await runner({
    databaseUrl: databaseUrlSchema.parse(databaseUrl),
    direction,
    count: direction === 'down' ? 1 : Infinity,
    dir: resolve(__dirname, '../../migrations'),
    migrationsTable: 'schema_migrations',
    schema,
    createSchema: Boolean(schema),
    log: () => undefined,
  });
}

if (require.main === module) {
  migrate(
    process.env.DATABASE_URL ?? '',
    process.argv[2] === 'down' ? 'down' : 'up',
  ).catch((error: unknown) => {
    console.error(
      'Migration failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    process.exitCode = 1;
  });
}
