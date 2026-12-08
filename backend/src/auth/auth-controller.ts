import type { CookieOptions, RequestHandler } from 'express';
import { input } from '../http/validate';
import { sessionCookie } from './auth-middleware';
import { loginSchema, registerSchema } from './auth-schema';
import type { AuthService } from './auth-service';

export function authController(service: AuthService, secure: boolean) {
  const cookie: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/api/v1',
  };

  const register: RequestHandler = async (req, res) => {
    const user = await service.register(
      input<typeof registerSchema>(res, 'body'),
      req.auth,
    );
    res.status(201).json({ data: user });
  };
  const login: RequestHandler = async (_req, res) => {
    const session = await service.login(input<typeof loginSchema>(res, 'body'));
    res.set('Cache-Control', 'no-store');
    res.cookie(sessionCookie, session.token, {
      ...cookie,
      maxAge: session.expiresIn * 1000,
    });
    res.json({ data: session });
  };
  const me: RequestHandler = (req, res) => {
    res.set('Cache-Control', 'no-store').json({ data: req.auth });
  };
  const logout: RequestHandler = (_req, res) => {
    res.clearCookie(sessionCookie, cookie).status(204).end();
  };
  return { register, login, me, logout };
}
