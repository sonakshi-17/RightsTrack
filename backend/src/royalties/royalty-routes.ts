import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate, requireAdmin } from '../auth/auth-middleware';
import type { AuthService } from '../auth/auth-service';
import { validate } from '../http/validate';
import { royaltyController } from './royalty-controller';
import { reportQuery, saleBody, salesQuery } from './royalty-schema';
import { royaltyService } from './royalty-service';

export function royaltyRoutes(pool: Pool, auth: AuthService) {
  const routes = Router();
  const controller = royaltyController(royaltyService(pool));
  const session = authenticate(auth);
  routes.get(
    '/sales-entries',
    session,
    validate(salesQuery, 'query'),
    controller.list,
  );
  routes.post(
    '/sales-entries',
    session,
    requireAdmin,
    validate(saleBody, 'body'),
    controller.create,
  );
  routes.get(
    '/reports/royalties',
    session,
    validate(reportQuery, 'query'),
    controller.report,
  );
  routes.get('/dashboard', session, controller.dashboard);
  return routes;
}
