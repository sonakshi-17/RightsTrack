import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { z } from 'zod';
import {
  api,
  ApiError,
  type Envelope,
  unauthorizedEvent,
  write,
} from '../lib/api';

export type User = { id: string; email: string; role: 'admin' | 'viewer' };
const sessionKey = ['session'];

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z
    .string()
    .min(1, 'Enter your password.')
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      'Use at most 72 UTF-8 bytes.',
    ),
});
type Credentials = z.infer<typeof loginSchema>;

export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: async ({ signal }) => {
      try {
        return (await api<Envelope<User>>('/auth/me', { signal }, false)).data;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

function clearSession(client: ReturnType<typeof useQueryClient>) {
  void client.cancelQueries();
  client.setQueryData(sessionKey, null);
  client.removeQueries({
    predicate: (query) => query.queryKey[0] !== 'session',
  });
  client.getMutationCache().clear();
}

export function useSessionExpiry() {
  const client = useQueryClient();
  useEffect(() => {
    const expire = () => clearSession(client);
    window.addEventListener(unauthorizedEvent, expire);
    return () => window.removeEventListener(unauthorizedEvent, expire);
  }, [client]);
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (credentials: Credentials) => {
      const result = await write<Envelope<{ user: User }>>(
        '/auth/login',
        'POST',
        credentials,
        false,
      );
      return result.data.user;
    },
    onSuccess: (user) => client.setQueryData(sessionKey, user),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => write('/auth/logout', 'POST'),
    onSuccess: () => clearSession(client),
  });
}
