import { Router } from 'express';
import type { ZodTypeAny, output } from 'zod';
import { authenticate, requireAdmin } from '../auth/auth-middleware';
import type { AuthService } from '../auth/auth-service';
import { crudController, type CrudService } from './crud-controller';
import { idParams } from './list';
import { validate } from './validate';

export function crudRoutes<Body extends ZodTypeAny, Query extends ZodTypeAny>(
  auth: AuthService,
  body: Body,
  query: Query,
  service: CrudService<output<Body>, output<Query>>,
) {
  const routes = Router();
  const controller = crudController<Body, Query>(service);
  routes.use(authenticate(auth));
  routes.get('/', validate(query, 'query'), controller.list);
  routes.get('/:id', validate(idParams, 'params'), controller.get);
  routes.post('/', requireAdmin, validate(body, 'body'), controller.create);
  routes.put(
    '/:id',
    requireAdmin,
    validate(idParams, 'params'),
    validate(body, 'body'),
    controller.update,
  );
  routes.delete(
    '/:id',
    requireAdmin,
    validate(idParams, 'params'),
    controller.remove,
  );
  return routes;
}
