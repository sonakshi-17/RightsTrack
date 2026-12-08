import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeDollarSign,
  Clapperboard,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useDeferredValue, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { useSession } from '../auth/auth';
import { Dialog, Form, ReferenceField, TextField } from '../components/Forms';
import { ServerGrid } from '../components/ServerGrid';
import { ErrorNotice, Loading } from '../components/States';
import { api, type Envelope, type Filters, write } from '../lib/api';
import { money, monthLabel } from '../lib/format';
import type { DashboardData, Right } from '../lib/models';
import { PageHeader, SearchField } from './CatalogPages';
import { reportColumns, rightColumns, salesColumns } from './columns';
import { saleSchema } from './schemas';

const activeColumns = rightColumns.filter(
  (col) => col.field !== 'startDate' && col.field !== 'exclusive',
);

export function DashboardPage() {
  const summary = useQuery({
    queryKey: ['data', 'dashboard'],
    queryFn: async ({ signal }) =>
      (await api<Envelope<DashboardData>>('/dashboard', { signal })).data,
  });
  const today = new Date().toISOString().slice(0, 10);
  const filters = useMemo(
    () => ({ activeOn: today, sortBy: 'endDate' }),
    [today],
  );
  const data = summary.data;
  return (
    <>
      <PageHeader title="Dashboard" />
      {summary.isPending && <Loading label="Loading workspace summary…" />}
      <ErrorNotice error={summary.error} retry={() => void summary.refetch()} />
      {data && (
        <div className="metrics">
          <article className="metric">
            <span className="metric-icon">
              <Clapperboard size={19} aria-hidden="true" />
            </span>
            <h2>Total titles</h2>
            <strong>{data.totalTitles.toLocaleString()}</strong>
            <Link to="/titles">
              View catalog <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
          <article className="metric">
            <span className="metric-icon green">
              <ShieldCheck size={19} aria-hidden="true" />
            </span>
            <h2>Active rights</h2>
            <strong>{data.activeRights.toLocaleString()}</strong>
            <Link to="/rights">
              View rights <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
          <article className="metric">
            <span className="metric-icon amber">
              <BadgeDollarSign size={20} aria-hidden="true" />
            </span>
            <h2>Royalties due</h2>
            {data.royaltiesDue.length ? (
              <ul className="money-stack">
                {data.royaltiesDue.map(({ amountDue, currency }) => (
                  <li key={currency}>
                    <strong>{money(amountDue, currency)}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <strong>0.00</strong>
            )}
            <span className="muted metric-period">
              {monthLabel(data.period.from)}
            </span>
          </article>
        </div>
      )}
      <div className="section-heading">
        <h2>Active licensing rights</h2>
        <Link className="text-link" to="/rights">
          All rights <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <ServerGrid
        label="Active licensing rights"
        path="/rights"
        columns={activeColumns}
        filters={filters}
        empty="There are no active licensing rights."
      />
    </>
  );
}

type CreatedSale = {
  royaltyTotal: string;
  currency: string;
  statements: { rightsHolderId: string; amountDue: string }[];
};
const rightLabel = (right: Right) =>
  `${right.licenseeName} · ${right.territory} (${right.startDate} to ${right.endDate})`;

function SaleForm({
  saved,
  close,
}: {
  saved: (result: Envelope<CreatedSale>) => void;
  close: () => void;
}) {
  return (
    <Form
      initial={{
        titleId: '',
        rightId: '',
        periodStart: '',
        periodEnd: '',
        grossRevenue: '',
        currency: 'USD',
      }}
      schema={saleSchema}
      save={(body) =>
        write<Envelope<CreatedSale>>('/sales-entries', 'POST', body)
      }
      onSaved={saved}
      cancel={close}
      submitLabel="Record sale"
    >
      {({ values, change, error }) => (
        <>
          <ReferenceField
            path="/titles"
            label="Title"
            value={values.titleId}
            onChange={(value) => {
              change('titleId', value);
              change('rightId', '');
            }}
            error={error('titleId')}
          />
          <ReferenceField<Right>
            path="/rights"
            label="Licensing right"
            labelFor={rightLabel}
            disabled={!values.titleId}
            filters={{ titleId: values.titleId }}
            value={values.rightId}
            error={error('rightId')}
            onChange={(value) => change('rightId', value)}
          />
          <div className="field-row">
            <TextField
              label="Period start"
              type="date"
              value={values.periodStart}
              onChange={(value) => change('periodStart', value)}
              error={error('periodStart')}
            />
            <TextField
              label="Period end"
              type="date"
              value={values.periodEnd}
              onChange={(value) => change('periodEnd', value)}
              error={error('periodEnd')}
            />
          </div>
          <div className="field-row">
            <TextField
              label="Gross revenue"
              type="decimal"
              value={values.grossRevenue}
              onChange={(value) => change('grossRevenue', value)}
              error={error('grossRevenue')}
              placeholder="1250.00"
            />
            <TextField
              label="Currency"
              value={values.currency}
              onChange={(value) => change('currency', value)}
              error={error('currency')}
              placeholder="USD"
            />
          </div>
        </>
      )}
    </Form>
  );
}

export function SalesPage() {
  const admin = useSession().data?.role === 'admin';
  const client = useQueryClient();
  const [salesDialog, showSalesDialog] = useState(false);
  const [search, setSearch] = useState('');
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState<CreatedSale>();
  const q = useDeferredValue(search.trim());
  const filters = useMemo(() => ({ q }), [q]);
  async function saved({ data }: Envelope<CreatedSale>) {
    await client.invalidateQueries({ queryKey: ['data'] });
    setRevision((value) => value + 1);
    showSalesDialog(false);
    setNotice(data);
  }
  return (
    <>
      <PageHeader title="Sales & Royalties">
        {admin && (
          <button
            type="button"
            className="button primary"
            onClick={() => showSalesDialog(true)}
          >
            <Plus size={17} aria-hidden="true" /> Record sale
          </button>
        )}
      </PageHeader>
      {notice && (
        <p className="success-notice" role="status">
          Sale recorded. {notice.statements.length} statements allocated{' '}
          {money(notice.royaltyTotal, notice.currency)}.
        </p>
      )}
      <div className="table-tools">
        <SearchField
          value={search}
          change={setSearch}
          placeholder="Search sales"
        />
      </div>
      <ServerGrid
        path="/sales-entries"
        label="Sales and royalty pools"
        columns={salesColumns}
        filters={filters}
        revision={revision}
      />
      {salesDialog && (
        <Dialog title="Record a sale" close={() => showSalesDialog(false)}>
          <SaleForm
            saved={(result) => void saved(result)}
            close={() => showSalesDialog(false)}
          />
        </Dialog>
      )}
    </>
  );
}

const initialFilters = {
  from: '',
  to: '',
  titleId: '',
  rightsHolderId: '',
  currency: '',
};
const date = z.union([z.literal(''), z.string().date()]);
const reportFilters = z
  .object({
    from: date,
    to: date,
    titleId: z.string(),
    rightsHolderId: z.string(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^([A-Z]{3})?$/),
  })
  .refine(({ from, to }) => !from || !to || to >= from, {
    path: ['to'],
    message: 'To date must be on or after from date.',
  });

export function ReportPage() {
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [errors, setErrors] = useState<
    Partial<Record<keyof typeof initialFilters, string[]>>
  >({});
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const query = useMemo(() => ({ ...filters, q }), [filters, q]);
  const set = (key: keyof typeof draft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  function apply(event: FormEvent) {
    event.preventDefault();
    const result = reportFilters.safeParse(draft);
    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors);
      return;
    }
    setErrors({});
    setFilters(result.data);
  }

  return (
    <>
      <PageHeader title="Royalty Report" />
      <form className="report-filters" onSubmit={apply} noValidate>
        <div className="report-options">
          <TextField
            type="date"
            label="From"
            value={draft.from}
            onChange={(v) => set('from', v)}
            error={errors.from?.[0]}
          />
          <TextField
            type="date"
            label="To"
            value={draft.to}
            onChange={(v) => set('to', v)}
            error={errors.to?.[0]}
          />
          <ReferenceField
            path="/titles"
            label="Title"
            value={draft.titleId}
            onChange={(v) => set('titleId', v)}
            placeholder="All titles"
          />
          <ReferenceField
            path="/rights-holders"
            label="Rights holder"
            value={draft.rightsHolderId}
            onChange={(v) => set('rightsHolderId', v)}
            placeholder="All rights holders"
          />
          <TextField
            label="Currency"
            value={draft.currency}
            onChange={(v) => set('currency', v)}
            error={
              errors.currency
                ? 'Enter a three-letter currency code.'
                : undefined
            }
            placeholder="All currencies"
          />
        </div>
        <div className="filter-actions">
          <button className="button primary" type="submit">
            Apply filters
          </button>
          <button
            className="button"
            type="button"
            onClick={() => {
              setDraft(initialFilters);
              setFilters(initialFilters);
              setErrors({});
              setSearch('');
            }}
          >
            Reset
          </button>
        </div>
      </form>
      <div className="table-tools">
        <SearchField
          value={search}
          change={setSearch}
          placeholder="Search report"
        />
      </div>
      <ServerGrid
        path="/reports/royalties"
        label="Royalties by rights holder, title and currency"
        columns={reportColumns}
        filters={query}
        empty="No royalties match these filters."
      />
    </>
  );
}
