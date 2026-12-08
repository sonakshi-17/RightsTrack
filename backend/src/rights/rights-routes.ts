import type { Pool } from 'pg';
import type { AuthService } from '../auth/auth-service';
import { crudRoutes } from '../http/crud-routes';
import { rightBody, rightQuery } from './rights-schema';
import { rightsService } from './rights-service';

export const rightsRoutes = (pool: Pool, auth: AuthService) =>
  crudRoutes(auth, rightBody, rightQuery, rightsService(pool));
