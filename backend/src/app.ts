import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Pool } from 'pg';
import pino, { type Logger } from 'pino';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { sameOriginWrites } from './auth/auth-middleware';
import { authRoutes } from './auth/auth-routes';
import { authService } from './auth/auth-service';
import { catalogRoutes } from './catalog/catalog-routes';
import { ApiError, handleError, notFound } from './http/errors';
import { rightsRoutes } from './rights/rights-routes';
import { royaltyRoutes } from './royalties/royalty-routes';

type AppOptions = {
  pool: Pool;
  jwtSecret: string;
  secureCookies?: boolean;
  trustProxyHops?: number;
  logger?: Logger;
  authLimit?: number;
};

export function createApp(options: AppOptions) {
  const app = express();
  const logger = options.logger ?? pino();
  const auth = authService(options.pool, options.jwtSecret);
  app.disable('x-powered-by');
  app.set('trust proxy', options.trustProxyHops ?? 0);
  app.use(
    pinoHttp({
      logger,
      genReqId: () => randomUUID(),
      wrapSerializers: false,
      serializers: {
        req: (req: { id?: string; method?: string; url?: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url?.split('?')[0],
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
        err: () => ({ type: 'RequestError' }),
      },
      autoLogging: { ignore: (req) => req.url === '/api/health' },
    }),
  );
  app.use(helmet());
  app.get('/api/openapi.json', (_req, res) => {
    res.sendFile(resolve(__dirname, '../../docs/openapi.json'));
  });
  app.use(
    '/api/docs',
    ...swaggerUi.serve,
    swaggerUi.setup(undefined, {
      swaggerOptions: { url: '/api/openapi.json', validatorUrl: null },
    }),
  );
  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/v1', sameOriginWrites);
  app.get('/api/health', async (_req, res) => {
    try {
      await options.pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use(
    '/api/v1',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_req, _res, next) =>
        next(
          new ApiError(
            429,
            'RATE_LIMIT',
            'Too many requests. Try again shortly.',
          ),
        ),
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.use(
    '/api/v1/auth',
    authRoutes(auth, options.secureCookies ?? false, options.authLimit),
  );
  app.use('/api/v1', catalogRoutes(options.pool, auth));
  app.use('/api/v1/rights', rightsRoutes(options.pool, auth));
  app.use('/api/v1', royaltyRoutes(options.pool, auth));
  app.use(notFound);
  app.use(handleError);
  return app;
}
