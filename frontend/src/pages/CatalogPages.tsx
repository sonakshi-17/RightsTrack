import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColDef } from 'ag-grid-community';
import type { CustomCellRendererProps } from 'ag-grid-react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { useSession } from '../auth/auth';
import {
  Dialog,
  Form,
  ReferenceField,
  SelectField,
  TextField,
  type Option,
} from '../components/Forms';
import { ServerGrid } from '../components/ServerGrid';
import { Empty, ErrorNotice, Loading } from '../components/States';
import { api, type Envelope, type Filters, write } from '../lib/api';
import type { Holder, Licensee, Right, Share, Title } from '../lib/models';
import {
  holderColumns,
  licenseeColumns,
  rightColumns,
  titleColumns,
} from './columns';
import {
  holderSchema,
  licenseeSchema,
  rightSchema,
  shareSchema,
  titleSchema,
} from './schemas';

const typeOptions: Option[] = [
  { id: 'film', label: 'Film' },
  { id: 'song', label: 'Song' },
  { id: 'show', label: 'Show' },
];
const exclusivityOptions: Option[] = [
  { id: 'true', label: 'Exclusive' },
  { id: 'false', label: 'Non-exclusive' },
];

export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {children}
    </header>
  );
}

export function SearchField({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search-field">
      <Search size={16} aria-hidden="true" />
      <input
        aria-label={placeholder}
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );
}

type CrudProps<T> = {
  title: string;
  noun: string;
  path: string;
  columns: ColDef<T>[];
  name: (row: T) => string;
  editor: (
    row: T | undefined,
    saved: () => void,
    close: () => void,
  ) => ReactNode;
  filter?: { label: string; key: string; options: Option[] };
  shareEditor?: (
    row: T,
    saved: () => void,
    close: () => void,
    canEdit: boolean,
  ) => ReactNode;
};

function CrudPage<T extends { id: string }>({
  title,
  noun,
  path,
  columns,
  name,
  editor,
  filter,
  shareEditor,
}: CrudProps<T>) {
  const canEdit = useSession().data?.role === 'admin';
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const [selectedFilter, changeFilter] = useState('');
  const filterKey = filter?.key;
  const filters = useMemo<Filters>(
    () => ({ q, ...(filterKey ? { [filterKey]: selectedFilter } : {}) }),
    [q, filterKey, selectedFilter],
  );
  const [dialog, setDialog] = useState<
    { kind: 'add' } | { kind: 'edit' | 'delete' | 'shares'; row: T }
  >();
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const close = () => setDialog(undefined);
  async function saved(message: string) {
    await client.invalidateQueries({ queryKey: ['data'] });
    setRevision((value) => value + 1);
    close();
    setNotice(message);
  }

  const remove = useMutation({
    mutationFn: (id: string) => write(`${path}/${id}`, 'DELETE'),
    onSuccess: () => saved(`${noun} deleted.`),
  });
  const displayedColumns = useMemo<ColDef<T>[]>(() => {
    if (!canEdit && !shareEditor) return columns;
    return [
      ...columns,
      {
        headerName: 'Actions',
        colId: 'actions',
        minWidth: shareEditor && canEdit ? 170 : 120,
        sortable: false,
        flex: 0,
        cellRenderer: ({ data }: CustomCellRendererProps<T>) =>
          data && (
            <div className="row-actions">
              {shareEditor && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setDialog({ kind: 'shares', row: data })}
                  aria-label={`Shares for ${name(data)}`}
                >
                  Shares
                </button>
              )}
              {canEdit && (
                <>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Edit ${name(data)}`}
                    onClick={() => setDialog({ kind: 'edit', row: data })}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${name(data)}`}
                    onClick={() => setDialog({ kind: 'delete', row: data })}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ),
      },
    ];
  }, [columns, canEdit, shareEditor, name]);

  return (
    <>
      <PageHeader title={title}>
        {canEdit && (
          <button
            className="button primary"
            type="button"
            onClick={() => setDialog({ kind: 'add' })}
          >
            <Plus size={17} aria-hidden="true" /> Add {noun.toLowerCase()}
          </button>
        )}
      </PageHeader>
      {notice && (
        <p className="success-notice" role="status">
          {notice}
        </p>
      )}
      <div className="table-tools">
        <SearchField
          value={search}
          change={setSearch}
          placeholder={`Search ${title.toLowerCase()}`}
        />
        {filter && (
          <SelectField
            label={filter.label}
            value={selectedFilter}
            onChange={changeFilter}
            options={filter.options}
            placeholder="All"
          />
        )}
      </div>
      <ServerGrid
        path={path}
        columns={displayedColumns}
        filters={filters}
        label={`${title} table`}
        revision={revision}
      />
      {dialog?.kind === 'add' && (
        <Dialog title={`Add ${noun.toLowerCase()}`} close={close}>
          {editor(undefined, () => void saved(`${noun} added.`), close)}
        </Dialog>
      )}
      {dialog?.kind === 'edit' && (
        <Dialog title={`Edit ${noun.toLowerCase()}`} close={close}>
          {editor(dialog.row, () => void saved(`${noun} updated.`), close)}
        </Dialog>
      )}
      {dialog?.kind === 'shares' && (
        <Dialog title={`Shares for ${name(dialog.row)}`} close={close}>
          {shareEditor?.(
            dialog.row,
            () => void saved('Rights-holder shares saved.'),
            close,
            canEdit,
          )}
        </Dialog>
      )}
      {dialog?.kind === 'delete' && (
        <Dialog
          title={`Delete ${noun.toLowerCase()}`}
          close={() => {
            remove.reset();
            close();
          }}
        >
          <p className="dialog-copy">
            Delete <strong>{name(dialog.row)}</strong> from the workspace?
          </p>
          <ErrorNotice error={remove.error} />
          <div className="dialog-actions">
            <button
              type="button"
              className="button"
              disabled={remove.isPending}
              onClick={() => {
                remove.reset();
                close();
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate(dialog.row.id)}
            >
              {remove.isPending ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const getName = (row: { name: string }) => row.name;
const getRightName = (row: Right) => `${row.titleName} (${row.territory})`;
const entitySave = (
  path: string,
  row: { id: string } | undefined,
  body: unknown,
) => write(row ? `${path}/${row.id}` : path, row ? 'PUT' : 'POST', body);

type Editors<T> = { row?: T; saved: () => void; close: () => void };

function TitleForm({ row, saved, close }: Editors<Title>) {
  return (
    <Form
      initial={{
        name: row?.name ?? '',
        type: String(row?.type ?? ''),
        releaseYear: row ? String(row.releaseYear) : '',
      }}
      schema={titleSchema}
      save={(body) => entitySave('/titles', row, body)}
      onSaved={saved}
      cancel={close}
    >
      {({ values, change, error }) => (
        <>
          <TextField
            label="Title name"
            value={values.name}
            onChange={(value) => change('name', value)}
            error={error('name')}
          />
          <div className="field-row">
            <SelectField
              label="Format"
              value={values.type}
              onChange={(value) => change('type', value)}
              options={typeOptions}
              error={error('type')}
            />
            <TextField
              label="Release year"
              value={values.releaseYear}
              onChange={(value) => change('releaseYear', value)}
              error={error('releaseYear')}
              placeholder="2026"
            />
          </div>
        </>
      )}
    </Form>
  );
}

function HolderForm({ row, saved, close }: Editors<Holder>) {
  return (
    <Form
      initial={{ name: row?.name ?? '', email: row?.email ?? '' }}
      schema={holderSchema}
      save={(body) => entitySave('/rights-holders', row, body)}
      onSaved={saved}
      cancel={close}
    >
      {({ values, change, error }) => (
        <>
          <TextField
            label="Rights holder name"
            value={values.name}
            onChange={(value) => change('name', value)}
            error={error('name')}
          />
          <TextField
            label="Email address"
            type="email"
            value={values.email}
            onChange={(value) => change('email', value)}
            error={error('email')}
          />
        </>
      )}
    </Form>
  );
}

function LicenseeForm({ row, saved, close }: Editors<Licensee>) {
  return (
    <Form
      initial={{ name: row?.name ?? '' }}
      schema={licenseeSchema}
      save={(body) => entitySave('/licensees', row, body)}
      onSaved={saved}
      cancel={close}
    >
      {({ values, change, error }) => (
        <TextField
          label="Licensee name"
          value={values.name}
          onChange={(value) => change('name', value)}
          error={error('name')}
        />
      )}
    </Form>
  );
}

export function RightForm({ row, saved, close }: Editors<Right>) {
  return (
    <Form
      initial={{
        titleId: row?.titleId ?? '',
        licenseeId: row?.licenseeId ?? '',
        territory: row?.territory ?? '',
        startDate: row?.startDate ?? '',
        endDate: row?.endDate ?? '',
        exclusive: row?.exclusive ?? false,
        royaltyPercent: row?.royaltyPercent ?? '',
      }}
      schema={rightSchema}
      save={(body) => entitySave('/rights', row, body)}
      onSaved={saved}
      cancel={close}
    >
      {({ values, change, error }) => (
        <>
          <div className="field-row">
            <ReferenceField
              path="/titles"
              label="Title"
              value={values.titleId}
              selectedLabel={row?.titleName}
              onChange={(value) => change('titleId', value)}
              error={error('titleId')}
            />
            <ReferenceField
              path="/licensees"
              label="Licensee"
              value={values.licenseeId}
              selectedLabel={row?.licenseeName}
              onChange={(value) => change('licenseeId', value)}
              error={error('licenseeId')}
            />
          </div>
          <div className="field-row">
            <TextField
              label="Territory"
              value={values.territory}
              onChange={(value) => change('territory', value)}
              error={error('territory')}
              placeholder="WORLD or US"
            />
            <TextField
              label="Royalty percentage"
              type="decimal"
              value={values.royaltyPercent}
              onChange={(value) => change('royaltyPercent', value)}
              error={error('royaltyPercent')}
              placeholder="12.50"
            />
          </div>
          <div className="field-row">
            <TextField
              label="Start date"
              type="date"
              value={values.startDate}
              onChange={(value) => change('startDate', value)}
              error={error('startDate')}
            />
            <TextField
              label="End date"
              type="date"
              value={values.endDate}
              onChange={(value) => change('endDate', value)}
              error={error('endDate')}
            />
          </div>
          <label className="check-field">
            <input
              type="checkbox"
              checked={values.exclusive}
              onChange={(event) => change('exclusive', event.target.checked)}
            />{' '}
            Exclusive right
          </label>
        </>
      )}
    </Form>
  );
}

type ShareDraft = Share & { key: string };
function ShareEditor({
  row,
  saved,
  close,
  canEdit,
}: Editors<Title> & { row: Title; canEdit: boolean }) {
  const path = `/titles/${row.id}/rights-holders`;
  const shares = useQuery({
    queryKey: ['data', path],
    queryFn: async ({ signal }) =>
      (await api<Envelope<Share[]>>(path, { signal })).data,
  });
  if (shares.isPending) return <Loading label="Loading shares…" />;
  if (shares.error)
    return (
      <ErrorNotice error={shares.error} retry={() => void shares.refetch()} />
    );
  if (!canEdit)
    return shares.data?.length ? (
      <ul className="share-list">
        {shares.data.map((split) => (
          <li key={split.rightsHolderId}>
            <span>{split.name}</span>
            <strong>{split.sharePercent}%</strong>
          </li>
        ))}
      </ul>
    ) : (
      <Empty label="No rights-holder shares have been assigned." />
    );

  return (
    <Form
      initial={{
        shares: (shares.data ?? []).map((share) => ({
          ...share,
          key: share.rightsHolderId,
        })) as ShareDraft[],
      }}
      schema={shareSchema}
      save={(body) => write(path, 'PUT', body)}
      onSaved={saved}
      cancel={close}
      submitLabel="Save shares"
    >
      {({ values, change, error }) => (
        <>
          <p className="muted">
            Assign 100% of this title to its rights holders.
          </p>
          {values.shares.map((split, index) => {
            const update = (patch: Partial<ShareDraft>) =>
              change(
                'shares',
                values.shares.map((item) =>
                  item.key === split.key ? { ...item, ...patch } : item,
                ),
              );
            return (
              <div className="share-row" key={split.key}>
                <ReferenceField
                  path="/rights-holders"
                  label={`Rights holder ${index + 1}`}
                  value={split.rightsHolderId}
                  selectedLabel={split.name}
                  onChange={(value) => update({ rightsHolderId: value })}
                />
                <TextField
                  label="Share %"
                  type="decimal"
                  value={split.sharePercent}
                  onChange={(value) => update({ sharePercent: value })}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove share ${index + 1}`}
                  onClick={() =>
                    change(
                      'shares',
                      values.shares.filter((item) => item.key !== split.key),
                    )
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
          {error('shares') && (
            <p role="alert" className="field-error">
              {error('shares')}
            </p>
          )}
          <button
            type="button"
            className="button self-start"
            onClick={() =>
              change('shares', [
                ...values.shares,
                {
                  key: crypto.randomUUID(),
                  rightsHolderId: '',
                  name: '',
                  sharePercent: '',
                },
              ])
            }
          >
            <Plus size={16} aria-hidden="true" /> Add holder
          </button>
        </>
      )}
    </Form>
  );
}

const titleEditor: CrudProps<Title>['editor'] = (row, saved, close) => (
  <TitleForm row={row} saved={saved} close={close} />
);
const shareEditor: CrudProps<Title>['shareEditor'] = (
  row,
  saved,
  close,
  canEdit,
) => <ShareEditor {...{ row, saved, close, canEdit }} />;
const holderEditor: CrudProps<Holder>['editor'] = (row, saved, close) => (
  <HolderForm row={row} saved={saved} close={close} />
);
const licenseeEditor: CrudProps<Licensee>['editor'] = (row, saved, close) => (
  <LicenseeForm row={row} saved={saved} close={close} />
);
const rightEditor: CrudProps<Right>['editor'] = (row, saved, close) => (
  <RightForm row={row} saved={saved} close={close} />
);

export function TitlesPage() {
  return (
    <CrudPage
      title="Titles"
      noun="Title"
      path="/titles"
      columns={titleColumns}
      name={getName}
      editor={titleEditor}
      shareEditor={shareEditor}
      filter={{ label: 'Format', key: 'type', options: typeOptions }}
    />
  );
}
export function HoldersPage() {
  return (
    <CrudPage
      title="Rights Holders"
      noun="Rights holder"
      path="/rights-holders"
      columns={holderColumns}
      name={getName}
      editor={holderEditor}
    />
  );
}
export function LicenseesPage() {
  return (
    <CrudPage
      title="Licensees"
      noun="Licensee"
      path="/licensees"
      columns={licenseeColumns}
      name={getName}
      editor={licenseeEditor}
    />
  );
}
export function RightsPage() {
  return (
    <CrudPage
      title="Rights"
      noun="Right"
      path="/rights"
      columns={rightColumns}
      name={getRightName}
      editor={rightEditor}
      filter={{
        label: 'License',
        key: 'exclusive',
        options: exclusivityOptions,
      }}
    />
  );
}
