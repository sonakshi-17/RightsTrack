export type Item = { id: string; name: string };
export type Title = Item & {
  type: 'film' | 'song' | 'show';
  releaseYear: number;
  createdAt: string;
};
export type Holder = Item & { email: string };
export type Licensee = Item;
export type Right = {
  id: string;
  titleId: string;
  titleName: string;
  licenseeId: string;
  licenseeName: string;
  territory: string;
  startDate: string;
  endDate: string;
  exclusive: boolean;
  royaltyPercent: string;
};
export type Share = {
  rightsHolderId: string;
  name: string;
  sharePercent: string;
};
export type Sale = {
  id: string;
  titleName: string;
  territory: string;
  periodStart: string;
  periodEnd: string;
  grossRevenue: string;
  currency: string;
  royaltyTotal: string;
  statementCount: number;
};
export type ReportRow = {
  id: string;
  titleName: string;
  rightsHolderName: string;
  currency: string;
  amountDue: string;
  salesCount: number;
};
export type DashboardData = {
  totalTitles: number;
  activeRights: number;
  period: { from: string; to: string };
  royaltiesDue: { currency: string; amountDue: string }[];
};
