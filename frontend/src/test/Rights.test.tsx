import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColDef } from 'ag-grid-community';
import { describe, expect, it, vi } from 'vitest';
import { RightsPage } from '../pages/CatalogPages';

vi.mock('../components/ServerGrid', () => ({
  ServerGrid: ({ columns }: { columns: ColDef[] }) => (
    <div role="table" aria-label="Rights table">
      {columns.map((column) => (
        <span key={column.colId ?? column.headerName}>{column.headerName}</span>
      ))}
    </div>
  ),
}));

const titleId = 'a0000000-0000-4000-8000-000000000001';
const licenseeId = 'a0000000-0000-4000-8000-000000000002';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const page = (data: unknown[]) =>
  json({ data, pagination: { page: 1, pageSize: 100, total: data.length } });

function mount(role: 'admin' | 'viewer', create?: () => Response) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/v1/auth/me')
      return json({ data: { role, email: `${role}@example.test`, id: role } });
    if (url.startsWith('/api/v1/titles?'))
      return page([{ id: titleId, name: 'Paper Satellites' }]);
    if (url.startsWith('/api/v1/licensees?'))
      return page([{ id: licenseeId, name: 'Framehouse' }]);
    if (url === '/api/v1/rights' && init?.method === 'POST')
      return create?.() ?? json({ data: {} }, 201);
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <RightsPage />
    </QueryClientProvider>,
  );
  return { fetch, user: userEvent.setup() };
}

describe('rights management', () => {
  it('shows the read-only table to viewers without editor controls', async () => {
    const { fetch } = mount('viewer');
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/v1/auth/me', expect.anything()),
    );
    expect(screen.getByRole('table', { name: 'Rights table' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Add right' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Actions')).not.toBeInTheDocument();
  });

  it('validates a new right inline before submitting', async () => {
    const { user, fetch } = mount('admin');
    await user.click(await screen.findByRole('button', { name: 'Add right' }));
    const modal = within(screen.getByRole('dialog', { name: 'Add right' }));
    await user.click(modal.getByRole('button', { name: 'Save changes' }));
    expect(modal.getByLabelText('Territory')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(
      modal.getByText('Use WORLD or a two-letter country code.'),
    ).toBeVisible();
    expect(
      fetch.mock.calls.some(
        ([url, init]) => url === '/api/v1/rights' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('shows the API overlap conflict and keeps the form open for correction', async () => {
    const conflict =
      'Conflicts with Framehouse’s WORLD right for "Paper Satellites".';
    const { user, fetch } = mount('admin', () =>
      json(
        {
          error: {
            code: 'RIGHT_OVERLAP',
            message: conflict,
            details: { conflictingRightId: 'existing' },
          },
        },
        409,
      ),
    );
    await user.click(await screen.findByRole('button', { name: 'Add right' }));
    const modal = within(screen.getByRole('dialog', { name: 'Add right' }));
    await modal.findByRole('option', { name: 'Paper Satellites' });
    await modal.findByRole('option', { name: 'Framehouse' });
    await user.selectOptions(
      modal.getByRole('combobox', { name: 'Title' }),
      titleId,
    );
    await user.selectOptions(
      modal.getByRole('combobox', { name: 'Licensee' }),
      licenseeId,
    );
    await user.type(modal.getByLabelText('Territory'), 'world');
    await user.type(modal.getByLabelText('Royalty percentage'), '12.50');
    fireEvent.change(modal.getByLabelText('Start date'), {
      target: { value: '2026-01-01' },
    });
    fireEvent.change(modal.getByLabelText('End date'), {
      target: { value: '2026-12-31' },
    });
    await user.click(modal.getByLabelText('Exclusive right'));
    await user.click(modal.getByRole('button', { name: 'Save changes' }));
    expect(await modal.findByRole('alert')).toHaveTextContent(conflict);
    expect(modal.getByLabelText('Territory')).toHaveValue('world');
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/rights',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          titleId,
          licenseeId,
          territory: 'WORLD',
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          exclusive: true,
          royaltyPercent: '12.50',
        }),
      }),
    );
  });
});
