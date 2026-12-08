import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../http/errors';
import { validate } from '../http/validate';
import { authController } from './auth-controller';
import { authenticate } from './auth-middleware';
import { loginSchema, registerSchema } from './auth-schema';
import type { AuthService } from './auth-service';

export function authRoutes(
  service: AuthService,
  secureCookies: boolean,
  limit = 15,
) {
  const routes = Router();
  const controller = authController(service, secureCookies);
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(
        new ApiError(
          429,
          'RATE_LIMIT',
          'Too many authentication attempts. Try again later.',
        ),
      ),
  });
  routes.post(
    '/register',
    authLimit,
    authenticate(service, false),
    validate(registerSchema, 'body'),
    controller.register,
  );
  routes.post(
    '/login',
    authLimit,
    validate(loginSchema, 'body'),
    controller.login,
  );
  routes.get('/me', authenticate(service), controller.me);
  routes.post('/logout', controller.logout);
  return routes;
}
