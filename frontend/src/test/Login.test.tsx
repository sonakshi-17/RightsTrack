import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { api } from '../lib/api';

vi.mock('../components/ServerGrid', () => ({ ServerGrid: () => null }));

const viewer = { id: 'viewer', email: 'viewer@example.test', role: 'viewer' };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function renderApp(path = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function fillLogin() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email address'), viewer.email);
  await user.type(screen.getByLabelText('Password'), 'demo-password');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('workspace login', () => {
  it('returns to the protected page and uses the cookie-backed session', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({}, 401))
      .mockResolvedValueOnce(
        json({ data: { user: viewer, token: 'not-stored' } }),
      );
    vi.stubGlobal('fetch', fetch);
    renderApp('/rights');
    await fillLogin();
    expect(
      await screen.findByRole('heading', { name: 'Rights' }),
    ).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/auth/login',
      expect.objectContaining({ credentials: 'same-origin', method: 'POST' }),
    );
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps form validation inline without making a login request', async () => {
    const fetch = vi.fn().mockResolvedValue(json({}, 401));
    vi.stubGlobal('fetch', fetch);
    renderApp('/login');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign in' }),
    );
    expect(screen.getByText('Enter a valid email address.')).toBeVisible();
    expect(screen.getByText('Enter your password.')).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('displays invalid credentials and keeps the user on the login page', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(json({}, 401))
        .mockResolvedValueOnce(
          json(
            {
              error: {
                code: 'INVALID_CREDENTIALS',
                message: 'Email or password is incorrect.',
              },
            },
            401,
          ),
        ),
    );
    renderApp();
    await fillLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect.',
    );
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });

  it('clears the session after sign-out', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(json({ data: viewer }))
        .mockResolvedValueOnce(new Response(null, { status: 204 })),
    );
    renderApp('/rights');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Sign out' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeVisible();
  });

  it('redirects to login when a protected API request returns 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(json({ data: viewer }))
        .mockResolvedValueOnce(
          json(
            { error: { code: 'INVALID_TOKEN', message: 'Session expired.' } },
            401,
          ),
        ),
    );
    renderApp('/rights');
    await screen.findByRole('heading', { name: 'Rights' });
    await expect(api('/rights')).rejects.toMatchObject({ status: 401 });
    expect(
      await screen.findByRole('heading', { name: 'Sign in' }),
    ).toBeVisible();
  });
});
