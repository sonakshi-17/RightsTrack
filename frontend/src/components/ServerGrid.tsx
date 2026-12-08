import { useQueryClient } from '@tanstack/react-query';
import {
  InfiniteRowModelModule,
  ModuleRegistry,
  PaginationModule,
  themeQuartz,
  type ColDef,
  type IDatasource,
} from 'ag-grid-community';
import { AgGridReact } from 'ag-grid-react';
import { useMemo, useRef, useState } from 'react';
import { list, type Filters } from '../lib/api';
import { Empty, ErrorNotice, Loading } from './States';

ModuleRegistry.registerModules([InfiniteRowModelModule, PaginationModule]);

const theme = themeQuartz.withParams({
  fontFamily: 'Segoe UI, system-ui, sans-serif',
  fontSize: 13,
  backgroundColor: '#ffffff',
  foregroundColor: '#292435',
  accentColor: '#6038aa',
  headerBackgroundColor: '#f8f7fb',
  headerTextColor: '#514a60',
  headerFontWeight: 650,
  borderColor: '#ece9f2',
  borderRadius: 0,
  wrapperBorder: false,
  rowHoverColor: '#faf8fd',
  rowHeight: 43,
  headerHeight: 43,
  spacing: 7,
});
const defaultColDef = {
  flex: 1,
  minWidth: 106,
  sortable: true,
  resizable: true,
};
const pageSize = 10;
const noFilters: Filters = {};
type GridState = {
  key: string;
  status: 'loading' | 'ready' | 'empty' | 'error';
  error?: unknown;
};

export function ServerGrid<T extends { id: string }>({
  path,
  columns,
  filters = noFilters,
  label,
  empty = 'No matching records.',
  revision = 0,
}: {
  path: string;
  columns: ColDef<T>[];
  filters?: Filters;
  label: string;
  empty?: string;
  revision?: number;
}) {
  const client = useQueryClient();
  const grid = useRef<AgGridReact<T>>(null);
  const request = useRef(0);
  const [state, setState] = useState<GridState>();
  const key = JSON.stringify([path, filters, revision]);
  const datasource = useMemo<IDatasource>(
    () => ({
      getRows(params) {
        // Keep sorting and pagination in the API, using the block requested by AG Grid.
        const requestId = ++request.current;
        const sort = params.sortModel[0];
        const query = {
          ...filters,
          page: Math.floor(params.startRow / pageSize) + 1,
          pageSize,
          sortBy: sort?.colId ?? filters.sortBy,
          sortOrder: sort?.sort ?? filters.sortOrder,
        };
        setState({ key, status: 'loading' });
        void client
          .fetchQuery({
            queryKey: ['data', path, query],
            queryFn: ({ signal }) => list<T>(path, query, signal),
          })
          .then(
            (page) => {
              params.successCallback(page.data, page.pagination.total);
              if (requestId === request.current)
                setState({
                  key,
                  status: page.pagination.total === 0 ? 'empty' : 'ready',
                });
            },
            (error: unknown) => {
              params.failCallback();
              if (requestId === request.current)
                setState({ key, status: 'error', error });
            },
          );
      },
      destroy() {
        request.current += 1;
      },
    }),
    [client, filters, key, path],
  );

  const status = state?.key === key ? state.status : 'loading';
  return (
    <section
      className="grid-card"
      aria-label={label}
      aria-busy={status === 'loading'}
    >
      <div className="grid-area">
        <AgGridReact<T>
          ref={grid}
          theme={theme}
          columnDefs={columns}
          defaultColDef={defaultColDef}
          rowModelType="infinite"
          datasource={datasource}
          cacheBlockSize={pageSize}
          maxBlocksInCache={3}
          maxConcurrentDatasourceRequests={1}
          pagination
          paginationPageSize={pageSize}
          paginationPageSizeSelector={false}
          suppressMultiSort
          sortingOrder={['asc', 'desc', null]}
          getRowId={({ data }) => data.id}
          suppressNoRowsOverlay
          loading={false}
        />
        {status !== 'ready' && (
          <div className="grid-state">
            {status === 'loading' && <Loading label="Loading records…" />}
            {status === 'empty' && <Empty label={empty} />}
            {status === 'error' && (
              <ErrorNotice
                error={state?.error}
                retry={() => grid.current?.api.purgeInfiniteCache()}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
}
