-- Up Migration
CREATE INDEX sales_entries_period_end_idx ON sales_entries (period_end, title_id);

-- Down Migration
DROP INDEX sales_entries_period_end_idx;
