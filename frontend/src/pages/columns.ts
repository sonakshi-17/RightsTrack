import type { ColDef } from 'ag-grid-community';
import { capitalize, money } from '../lib/format';
import type {
  Holder,
  Licensee,
  ReportRow,
  Right,
  Sale,
  Title,
} from '../lib/models';

export const titleColumns: ColDef<Title>[] = [
  { field: 'name', headerName: 'Title', minWidth: 180, flex: 2 },
  {
    field: 'type',
    headerName: 'Format',
    valueFormatter: ({ value }) => (value ? capitalize(value) : ''),
  },
  { field: 'releaseYear', headerName: 'Release year' },
];

export const holderColumns: ColDef<Holder>[] = [
  { field: 'name', headerName: 'Rights holder', minWidth: 150 },
  { field: 'email', headerName: 'Email address', minWidth: 235, flex: 2 },
];

export const licenseeColumns: ColDef<Licensee>[] = [
  { field: 'name', headerName: 'Licensee', minWidth: 180 },
];

export const rightColumns: ColDef<Right>[] = [
  { field: 'titleName', headerName: 'Title', minWidth: 164, flex: 1.4 },
  { field: 'licenseeName', headerName: 'Licensee', minWidth: 146, flex: 1.3 },
  { field: 'territory', headerName: 'Territory', minWidth: 92 },
  { field: 'startDate', headerName: 'Starts', minWidth: 110 },
  { field: 'endDate', headerName: 'Ends', minWidth: 110 },
  {
    field: 'exclusive',
    headerName: 'License',
    minWidth: 120,
    cellDataType: false,
    valueFormatter: ({ value }) =>
      value === undefined ? '' : value ? 'Exclusive' : 'Non-exclusive',
  },
  {
    field: 'royaltyPercent',
    headerName: 'Royalty',
    minWidth: 90,
    valueFormatter: ({ value }) => (value === undefined ? '' : `${value}%`),
  },
];

export const salesColumns: ColDef<Sale>[] = [
  { field: 'titleName', headerName: 'Title', minWidth: 175, flex: 1.5 },
  {
    field: 'territory',
    headerName: 'Territory',
    sortable: false,
    minWidth: 90,
  },
  { field: 'periodStart', headerName: 'Period start', minWidth: 120 },
  { field: 'periodEnd', headerName: 'Period end', minWidth: 120, sort: 'desc' },
  {
    field: 'grossRevenue',
    headerName: 'Gross revenue',
    minWidth: 147,
    valueFormatter: ({ value, data }) => money(value, data?.currency),
  },
  {
    field: 'royaltyTotal',
    headerName: 'Royalty pool',
    minWidth: 144,
    valueFormatter: ({ value, data }) => money(value, data?.currency),
  },
];

export const reportColumns: ColDef<ReportRow>[] = [
  {
    field: 'rightsHolderName',
    headerName: 'Rights holder',
    minWidth: 158,
    flex: 1.4,
  },
  { field: 'titleName', headerName: 'Title', minWidth: 162, flex: 1.4 },
  { field: 'currency', headerName: 'Currency', minWidth: 98 },
  { field: 'salesCount', headerName: 'Sales entries', minWidth: 120 },
  {
    field: 'amountDue',
    headerName: 'Amount due',
    minWidth: 150,
    valueFormatter: ({ value, data }) => money(value, data?.currency),
  },
];
