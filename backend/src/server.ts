import pino from 'pino';
import { z } from 'zod';
import { createApp } from './app';
import { databaseUrlSchema } from './config/env';
import { createPool } from './db/pool';

const logger = pino();
const schema = z.object({
  DATABASE_URL: databaseUrlSchema,
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  NODE_ENV: z.string().optional(),
});

function start() {
  const config = schema.safeParse(process.env);
  if (!config.success) {
    logger.fatal(
      { fields: Object.keys(config.error.flatten().fieldErrors) },
      'Invalid server configuration',
    );
    process.exitCode = 1;
    return;
  }
  const env = config.data;
  const pool = createPool(env.DATABASE_URL);
  pool.on('error', () =>
    logger.error('Unexpected idle PostgreSQL connection error'),
  );
  const app = createApp({
    pool,
    logger,
    jwtSecret: env.JWT_SECRET,
    secureCookies: env.COOKIE_SECURE
      ? env.COOKIE_SECURE === 'true'
      : env.NODE_ENV === 'production',
    trustProxyHops: env.TRUST_PROXY_HOPS,
  });
  const server = app.listen(env.PORT, () =>
    logger.info({ port: env.PORT }, 'RightsTrack API listening'),
  );
  server.on('error', (error: NodeJS.ErrnoException) => {
    logger.fatal({ code: error.code }, 'API listener failed');
    process.exitCode = 1;
    void pool
      .end()
      .catch(() => logger.error('PostgreSQL pool shutdown failed'));
  });
  function shutdown() {
    server.close((error) => {
      if (error) {
        logger.error('API listener shutdown failed');
        process.exitCode = 1;
      }
      void pool.end().catch(() => {
        logger.error('PostgreSQL pool shutdown failed');
        process.exitCode = 1;
      });
    });
  }
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start();
