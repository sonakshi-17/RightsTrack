import { z } from 'zod';

export const roleSchema = z.enum(['admin', 'viewer']);
export type Role = z.infer<typeof roleSchema>;
const email = z.string().trim().toLowerCase().email().max(254);
const password = z
  .string()
  .min(1)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Use at most 72 UTF-8 bytes.',
  );
export const loginSchema = z.object({ email, password }).strict();
export const registerSchema = loginSchema.extend({
  password: password.refine(
    (value) => value.length >= 12,
    'Use at least 12 characters.',
  ),
  role: roleSchema.default('viewer'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type SessionUser = { id: string; email: string; role: Role };
