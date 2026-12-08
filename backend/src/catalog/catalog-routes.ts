import { Router } from 'express';
import type { Pool } from 'pg';
import { authenticate, requireAdmin } from '../auth/auth-middleware';
import type { AuthService } from '../auth/auth-service';
import { crudRoutes } from '../http/crud-routes';
import { idParams } from '../http/list';
import { validate } from '../http/validate';
import { sharesController } from './catalog-controller';
import {
  holderRepository,
  licenseeRepository,
  titleRepository,
} from './catalog-repository';
import {
  holderBody,
  holderQuery,
  licenseeBody,
  licenseeQuery,
  sharesBody,
  titleBody,
  titleQuery,
} from './catalog-schema';
import { catalogService, sharesService } from './catalog-service';

export function catalogRoutes(pool: Pool, auth: AuthService) {
  const routes = Router();
  const shares = sharesController(sharesService(pool));
  routes.get(
    '/titles/:id/rights-holders',
    authenticate(auth),
    validate(idParams, 'params'),
    shares.get,
  );
  routes.put(
    '/titles/:id/rights-holders',
    authenticate(auth),
    requireAdmin,
    validate(idParams, 'params'),
    validate(sharesBody, 'body'),
    shares.set,
  );
  routes.use(
    '/titles',
    crudRoutes(
      auth,
      titleBody,
      titleQuery,
      catalogService(titleRepository(pool), 'Title'),
    ),
  );
  routes.use(
    '/rights-holders',
    crudRoutes(
      auth,
      holderBody,
      holderQuery,
      catalogService(holderRepository(pool), 'Rights holder'),
    ),
  );
  routes.use(
    '/licensees',
    crudRoutes(
      auth,
      licenseeBody,
      licenseeQuery,
      catalogService(licenseeRepository(pool), 'Licensee'),
    ),
  );
  return routes;
}
