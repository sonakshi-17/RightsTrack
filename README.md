# RightsTrack

RightsTrack is a full-stack media licensing and royalties workspace. Catalog films, songs, and shows, track where and when licensees can use them, and turn reported revenue into royalty statements for the people or organizations that own a share.

## Features

- Manage titles, rights holders, licensees, and ownership splits from one workspace.
- Catch exclusive licensing conflicts before saving a right, including conflicts with worldwide rights.
- Record sales and allocate every cent of the rounded royalty pool in a single transaction.
- Search, filter, sort, and paginate catalog and report data on the server.
- View the current month's royalty obligations by currency alongside title and active-right counts.
- Sign in as an admin to manage data or as a viewer to browse the workspace.

## Run with Docker

Use Docker with the Compose v2 plugin. From the repository root, copy `.env.example` to `.env`. Use `cp .env.example .env` in Bash or `Copy-Item .env.example .env` in PowerShell.

```sh
docker compose up --build --wait
docker compose exec api node backend/dist/db/seed.js
```

Open [the workspace](http://localhost:8080) or [Swagger UI](http://localhost:8080/api/docs/). Compose runs PostgreSQL 16, applies migrations before the API starts, and serves the React build through Nginx. PostgreSQL data persists in the Compose volume.

### Demo accounts

Use the passwords from your local `.env`. The seed inserts 10 titles, five rights holders, three licensees, 15 rights, six sales entries, and their statements. Running it again preserves existing demo records and passwords.

| Role   | Email                        | Local example password |
| ------ | ---------------------------- | ---------------------- |
| Admin  | `admin@rightstrack.example`  | `AdminDemo123!`        |
| Viewer | `viewer@rightstrack.example` | `ViewerDemo123!`       |

For a fresh workspace with your own accounts, skip seeding and create the first admin through `POST /api/v1/auth/register` before exposing the API. Use unique credentials, a unique JWT signing secret, and HTTPS with secure cookies in shared environments.

## Run without Docker

Install Node.js 20.19 or a newer 20.x release, along with PostgreSQL 16. Copy `.env.example` to `.env` and set both database URLs. To use the example URLs with a local PostgreSQL instance, run these commands as a PostgreSQL administrator, replacing `postgres` with your administrator username as needed.

```sh
psql -U postgres -c "CREATE ROLE rightstrack LOGIN PASSWORD 'local_dev_only';"
createdb -U postgres -O rightstrack rightstrack
createdb -U postgres -O rightstrack rightstrack_test

npm ci
npm run db:migrate
npm run db:seed
```

Run `npm run dev:api` and `npm run dev:web` in separate terminals. Open [the Vite workspace](http://localhost:5173) or [the direct Swagger UI](http://localhost:3000/api/docs/). Vite proxies `/api` to the API so browser requests stay on the same origin. The example environment file documents each setting.

## Run tests

Point `TEST_DATABASE_URL` at a dedicated PostgreSQL 16 database. With the default Compose configuration, create it once with `docker compose exec -T postgres createdb -U rightstrack rightstrack_test`. The integration suite applies the migrations and uses isolated schemas for its Supertest fixtures.

```sh
npm ci
npm run lint
npm run format:check
npm run type-check
npm test
npm run coverage
npm run build
```

Use `npm run test:unit` to run the royalty and overlap unit tests plus the React tests without PostgreSQL. The coverage command writes reports to `backend/coverage` and `frontend/coverage`. Jest enforces at least 80% line, statement, branch, and function coverage across the backend service and calculation files. GitHub Actions runs the coverage and build checks with a PostgreSQL 16 service.

## Architecture

```mermaid
flowchart LR
    subgraph client ["Browser"]
        workspace["React, TanStack Query and AG Grid"]
    end
    subgraph gateway ["Same-origin gateway"]
        proxy["Vite dev proxy or Nginx"]
    end
    subgraph service ["Express API"]
        routes["Routes and middleware"]
        controllers["Controllers"]
        logic["Services and transactions"]
        repositories["SQL repositories"]
    end
    subgraph datastore ["Database"]
        postgres[("PostgreSQL 16")]
    end
    workspace -->|"HTTP and session cookie"| proxy
    proxy -->|"/api/v1"| routes
    routes -->|"Validated request"| controllers
    controllers --> logic
    logic --> repositories
    repositories -->|"Parameterized SQL via pg"| postgres
```

| Choice                                              | Reason                                                                                                                                             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Express, strict TypeScript, and Zod                 | Keep input checks at the HTTP boundary, with typed services and explicit error responses.                                                          |
| PostgreSQL, `pg`, and SQL migrations                | Make the schema, foreign keys, report aggregation, and transaction boundaries visible in SQL.                                                      |
| React Router, TanStack Query, and AG Grid Community | Protect workspace routes and request only the sorted and filtered rows needed for each grid page.                                                  |
| JWT, bcrypt, Helmet, and Pino                       | Use short-lived signed sessions, store password hashes, set HTTP security headers, and log request outcomes without credentials or request bodies. |
| Jest, Supertest, Vitest, and React Testing Library  | Check the business rules in isolation, exercise the API against PostgreSQL, and test browser-facing behavior.                                      |

### Data model

```mermaid
erDiagram
    TITLES ||--o{ RIGHTS : licenses
    LICENSEES ||--o{ RIGHTS : holds
    TITLES ||--o{ TITLE_RIGHTS_HOLDERS : has
    RIGHTS_HOLDERS ||--o{ TITLE_RIGHTS_HOLDERS : owns
    TITLES ||--o{ SALES_ENTRIES : generates
    RIGHTS ||--o{ SALES_ENTRIES : covers
    SALES_ENTRIES ||--|{ ROYALTY_STATEMENTS : allocates
    RIGHTS_HOLDERS ||--o{ ROYALTY_STATEMENTS : receives

    USERS {
        uuid id PK
        text email UK
        text password_hash
        text role
        timestamptz created_at
    }
    TITLES {
        uuid id PK
        text name
        text type
        integer release_year
        timestamptz created_at
    }
    RIGHTS_HOLDERS {
        uuid id PK
        text name
        text email UK
    }
    LICENSEES {
        uuid id PK
        text name
    }
    RIGHTS {
        uuid id PK
        uuid title_id FK
        uuid licensee_id FK
        text territory
        date start_date
        date end_date
        boolean exclusive
        numeric royalty_percent
        timestamptz created_at
    }
    TITLE_RIGHTS_HOLDERS {
        uuid title_id PK,FK
        uuid rights_holder_id PK,FK
        numeric share_percent
    }
    SALES_ENTRIES {
        uuid id PK
        uuid title_id FK
        uuid right_id FK
        date period_start
        date period_end
        numeric gross_revenue
        text currency
        timestamptz created_at
    }
    ROYALTY_STATEMENTS {
        uuid id PK
        uuid sales_entry_id FK
        uuid rights_holder_id FK
        numeric amount_due
        timestamptz created_at
    }
```

`users` controls access to the workspace. A composite foreign key keeps a sale's right and title consistent. Related rights and statements protect historical data from deletion. Deleting an otherwise unused title cascades to its ownership split.

## API overview

All application routes use `/api/v1`. Supply an access token as `Authorization: Bearer <token>` for scripts, or sign in to receive a SameSite, HttpOnly browser cookie. The access token expires after one hour. Viewers can read workspace data. Admins can write it.

| Area                | Routes                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Authentication      | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`                                                       |
| Catalog CRUD        | `GET` and `POST` on `/titles`, `/rights-holders`, `/licensees`, and `/rights`. `GET`, `PUT`, and `DELETE` on each resource's `/:id`. |
| Ownership splits    | `GET /titles/:id/rights-holders` and `PUT /titles/:id/rights-holders`                                                                |
| Sales and reporting | `GET /sales-entries`, `POST /sales-entries`, `GET /reports/royalties`, and `GET /dashboard`                                          |

List endpoints accept `page`, `pageSize`, `sortBy`, `sortOrder`, and `q`, plus resource-specific filters. The royalty report also accepts `from`, `to`, `rightsHolderId`, `titleId`, and `currency`. Successful lists return `{ data, pagination }`. Errors return `{ error: { code, message, details? } }`. The detailed schema and supported sort fields are in the OpenAPI reference. [OpenAPI specification](docs/openapi.json)

## Design decisions

### Exclusive overlap

A conflict requires the same title, an inclusive date intersection, a matching territory or `WORLD` on either side, and at least one exclusive right. A right ending June 30 can coexist with one starting July 1. A second right starting June 30 shares a day and conflicts if the other conditions apply. The repository narrows candidates in SQL and the pure overlap function evaluates the rule, excluding the current right on updates.

The write transaction locks the title row before checking and saving. Concurrent requests for the same title serialize, including worldwide rights. Updates that move a right lock the two titles in a consistent order. A right with sales can receive a new future rate, but a title or date change that would invalidate a recorded sale returns 409.

### Royalty rounding and reporting

The service represents money in integer cents and percentages in basis points. It multiplies gross revenue by the royalty rate, rounds the pool half up to a cent, and floors each holder's exact allocation from that pool. Leftover cents go to the largest fractional remainders, with ascending holder ID breaking ties. A USD 0.05 pool split 50/50 yields USD 0.03 and USD 0.02. The statements always sum to USD 0.05.

The sales transaction verifies the right and the 100% split, inserts the sale, and writes its statements. Later share and rate edits apply to new sales. Reports aggregate stored statements by holder, title, and currency, with inclusive filters on the sales period end. The dashboard uses the current UTC calendar month. Currency totals stay separate.

## Project layout

- `backend/` contains the Express application, SQL migrations, seed script, and API tests.
- `frontend/` contains the React workspace and UI tests.
- `docs/` contains the OpenAPI reference served at `/api/docs/`.
- `.github/workflows/ci.yml` runs the project checks on push and pull request.

## How I used AI tools

I used Codex to scaffold the monorepo, draft migrations and the API and UI layers, generate boundary and integration test cases, and draft this documentation. I also used it to debug timestamp serialization and strict TypeScript errors, review React component and API patterns, and verify the sale-to-report flow against PostgreSQL in a browser.

## Project scope and future work

The workspace tracks amounts owed. Payment settlement, FX conversion, and amendments to recorded sales are future extensions. The current session uses an expiring JWT and browser sign-out. Server-side token revocation, a change audit trail, and idempotent sales import would be natural additions.
