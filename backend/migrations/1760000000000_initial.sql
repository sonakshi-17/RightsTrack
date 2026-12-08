-- Up Migration
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE titles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  type text NOT NULL CHECK (type IN ('film', 'song', 'show')),
  release_year integer NOT NULL CHECK (release_year BETWEEN 1800 AND 2200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE rights_holders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  email text NOT NULL UNIQUE CHECK (email = lower(email))
);

CREATE TABLE licensees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0)
);

CREATE TABLE rights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id uuid NOT NULL REFERENCES titles(id) ON DELETE RESTRICT,
  licensee_id uuid NOT NULL REFERENCES licensees(id) ON DELETE RESTRICT,
  territory text NOT NULL CHECK (territory ~ '^(WORLD|[A-Z]{2})$'),
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date > start_date),
  exclusive boolean NOT NULL,
  royalty_percent numeric(5,2) NOT NULL CHECK (royalty_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, title_id)
);

CREATE TABLE title_rights_holders (
  title_id uuid NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  rights_holder_id uuid NOT NULL REFERENCES rights_holders(id) ON DELETE RESTRICT,
  share_percent numeric(5,2) NOT NULL CHECK (share_percent BETWEEN 0 AND 100),
  PRIMARY KEY (title_id, rights_holder_id)
);

CREATE TABLE sales_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id uuid NOT NULL REFERENCES titles(id) ON DELETE RESTRICT,
  right_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  gross_revenue numeric(12,2) NOT NULL CHECK (gross_revenue >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (right_id, title_id) REFERENCES rights(id, title_id) ON DELETE RESTRICT
);

CREATE TABLE royalty_statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_entry_id uuid NOT NULL REFERENCES sales_entries(id) ON DELETE RESTRICT,
  rights_holder_id uuid NOT NULL REFERENCES rights_holders(id) ON DELETE RESTRICT,
  amount_due numeric(12,2) NOT NULL CHECK (amount_due >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sales_entry_id, rights_holder_id)
);

CREATE INDEX rights_overlap_idx ON rights (title_id, territory, start_date, end_date);
CREATE INDEX rights_licensee_idx ON rights (licensee_id);
CREATE INDEX title_rights_holders_holder_idx ON title_rights_holders (rights_holder_id);
CREATE INDEX sales_entries_right_idx ON sales_entries (right_id);
CREATE INDEX sales_entries_report_idx ON sales_entries (period_start, period_end);
CREATE INDEX sales_entries_title_idx ON sales_entries (title_id);
CREATE INDEX royalty_statements_holder_idx ON royalty_statements (rights_holder_id);

-- Down Migration
DROP TABLE royalty_statements, sales_entries, title_rights_holders, rights,
  licensees, rights_holders, titles, users;
