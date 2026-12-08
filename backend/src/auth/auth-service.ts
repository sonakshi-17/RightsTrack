import { compare, hash } from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import { z } from 'zod';
import { transaction } from '../db/pool';
import { ApiError } from '../http/errors';
import { authRepository } from './auth-repository';
import {
  roleSchema,
  type LoginInput,
  type RegisterInput,
  type SessionUser,
} from './auth-schema';

const issuer = 'rightstrack';
const audience = 'rightstrack-api';
export const sessionSeconds = 60 * 60;
const claims = z.object({
  sub: z.string().uuid(),
  email: z.string().email(),
  role: roleSchema,
});
// An ordinary bcrypt hash for comparable timing when an email has no account.
const dummyHash =
  '$2b$12$X7o91c1n2iJR9cd4qqTZ6eWNdFbXxxuDgnhzknpV7ShCWjwG3ID3S';

export function authService(pool: Pool, secret: string) {
  const repository = authRepository(pool);
  return {
    async register(data: RegisterInput, actor?: SessionUser) {
      // Hash outside the lock so concurrent registrations hold it only during database work.
      const passwordHash = await hash(data.password, 12);
      return transaction(pool, async (client) => {
        const first = await repository.lockRegistration(client);
        if (!first && !actor)
          throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
        if (!first && actor?.role !== 'admin')
          throw new ApiError(403, 'FORBIDDEN', 'Admin access is required.');
        return repository.create(
          client,
          data.email,
          passwordHash,
          first ? 'admin' : data.role,
        );
      });
    },
    async login(data: LoginInput) {
      const credentials = await repository.findCredentials(data.email);
      const matches = await compare(
        data.password,
        credentials?.passwordHash ?? dummyHash,
      );
      if (!credentials || !matches) {
        throw new ApiError(
          401,
          'INVALID_CREDENTIALS',
          'Email or password is incorrect.',
        );
      }
      const { id, email, role } = credentials;
      const token = jwt.sign({ email, role }, secret, {
        algorithm: 'HS256',
        subject: id,
        issuer,
        audience,
        expiresIn: sessionSeconds,
      });
      return { user: { id, email, role }, token, expiresIn: sessionSeconds };
    },
    verify(token: string): SessionUser {
      try {
        const { sub, email, role } = claims.parse(
          jwt.verify(token, secret, {
            algorithms: ['HS256'],
            issuer,
            audience,
          }),
        );
        return { id: sub, email, role };
      } catch {
        throw new ApiError(
          401,
          'INVALID_TOKEN',
          'Your session is invalid or has expired.',
        );
      }
    },
  };
}

export type AuthService = ReturnType<typeof authService>;
