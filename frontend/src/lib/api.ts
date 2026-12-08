export type Envelope<T> = { data: T };
export type Page<T> = Envelope<T[]> & {
  pagination: { page: number; pageSize: number; total: number };
};
export type Filters = Record<string, string | number | boolean | undefined>;
export const unauthorizedEvent = 'rightstrack:unauthorized';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  init?: RequestInit,
  notify = true,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      credentials: 'same-origin',
    });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'The server could not be reached. Try again.',
    );
  }
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401 && notify)
      window.dispatchEvent(new Event(unauthorizedEvent));
    throw new ApiError(
      response.status,
      payload?.error?.code ?? 'API_ERROR',
      payload?.error?.message ?? 'The request failed. Try again.',
      payload?.error?.details,
    );
  }
  if (payload === undefined)
    throw new ApiError(
      response.status,
      'INVALID_RESPONSE',
      'The server returned an invalid response.',
    );
  return payload as T;
}

export function list<T>(path: string, filters: Filters, signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return api<Page<T>>(`${path}?${params.toString()}`, { signal });
}

export function write<T>(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
  notify?: boolean,
) {
  return api<T>(
    path,
    {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers:
        body === undefined ? undefined : { 'Content-Type': 'application/json' },
    },
    notify,
  );
}

export function message(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Try again.';
}
