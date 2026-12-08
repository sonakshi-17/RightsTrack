import type { RequestHandler } from 'express';
import { ApiError } from '../http/errors';
import type { SessionUser } from './auth-schema';
import type { AuthService } from './auth-service';

declare module 'express-serve-static-core' {
  interface Request {
    auth?: SessionUser;
  }
}

export const sessionCookie = 'rightstrack_session';
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export const sameOriginWrites: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  const expected = `${req.protocol}://${req.get('host')}`;
  if (
    !safeMethods.has(req.method) &&
    !req.get('authorization') &&
    origin &&
    origin !== expected
  ) {
    next(
      new ApiError(
        403,
        'ORIGIN_FORBIDDEN',
        'Submit this request from RightsTrack.',
      ),
    );
    return;
  }
  next();
};

export function authenticate(
  service: AuthService,
  required = true,
): RequestHandler {
  return (req, _res, next) => {
    const authorization = req.get('authorization');
    const cookie: unknown = req.cookies[sessionCookie];
    const token =
      authorization === undefined
        ? cookie
        : /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];
    if (typeof token !== 'string') {
      if (required || authorization !== undefined) {
        next(new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.'));
        return;
      }
      next();
      return;
    }

    req.auth = service.verify(token);
    next();
  };
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.auth?.role !== 'admin') {
    next(new ApiError(403, 'FORBIDDEN', 'Admin access is required.'));
    return;
  }
  next();
};
