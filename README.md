# Product Management Assessment

A backend-only **Product Management System** built with **Node.js, Express, PostgreSQL, and Prisma**.
It provides JWT authentication, Category & Product CRUD with ownership rules, **asynchronous bulk CSV upload**, and **memory-safe streamed CSV report generation**.

---

## Features

- **JWT auth** — signup / login / logout (`bcrypt` password hashing)
- **Category CRUD** — soft delete, normalized-name uniqueness (deleted names are reusable)
- **Product CRUD** — server-side pagination, search, price filtering, sorting
- **Ownership** — anyone can read; only the creator can update/delete their resource
- **Bulk CSV upload** — validated, stored, processed in the background in batches; poll for status; row-level failures captured
- **CSV reports** — streamed straight from a PostgreSQL **server-side cursor** → CSV → HTTP response, with end-to-end backpressure (flat memory regardless of row count)
- **Swagger** docs, **Postman** collection, **Jest** tests

## Tech stack

Node.js · Express · PostgreSQL · Prisma · JWT · bcrypt · Multer · csv-parser · fast-csv · pg + pg-query-stream · Zod · Pino · Swagger · Jest + Supertest

---

## Architecture

Clean layering per module: **Controller → Service → Repository → PostgreSQL**.

```
src/
├── app.js                 # express app + middleware pipeline
├── server.js              # bootstrap + graceful shutdown
├── config/                # env, logger, prisma client, pg pool, swagger
├── middlewares/           # auth, validate (zod), error, rate limit, multer upload
├── utils/                 # ApiError, ApiResponse, asyncHandler, jwt, password, pagination
├── routes/index.js        # mounts modules; applies JWT to protected groups
└── modules/
    ├── auth/              # signup / login / logout / me
    ├── category/          # category CRUD
    ├── product/           # product CRUD
    ├── bulkUpload/        # upload + background streaming processor + status
    └── report/            # streamed CSV report (pg-query-stream)
```

**Middleware pipeline:** `helmet → cors → request logger → json/urlencoded → routes (rate limit + JWT + validation) → 404 → error handler`.

**Rate limiting** is applied per route group, not globally:

- `/auth` (signup/login) — **per IP** (`RATE_LIMIT_AUTH_MAX`, default 50/window): brute-force guard before any user exists.
- All protected routes — **per authenticated user**, keyed by JWT user id (`RATE_LIMIT_MAX`, default 300/window): one busy client can't exhaust the limit for others sharing an IP.

---

## Prerequisites

- Node.js 18+
- PostgreSQL 13+

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
#   → set DATABASE_URL and JWT_SECRET

# 3. Create the database schema
npm run prisma:generate
npm run prisma:migrate          # creates tables (dev)
#   (production: npm run prisma:deploy)

# 4. Add the partial unique index for category names
#    (Prisma can't express partial indexes; this enforces uniqueness only
#     among non-deleted categories so deleted names can be reused)
npm run db:index
#   or: psql "$DATABASE_URL" -f prisma/sql/partial_unique_index.sql

# 5. Run
npm run dev      # nodemon
npm start        # production
```

API base URL: `http://localhost:3000`
Swagger UI: `http://localhost:3000/docs` · OpenAPI JSON: `/docs.json`

---

## Data model

| Entity                     | Key fields                                                                      | Notes                                                                           |
| -------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `users`                    | `user_id` (UUID), `email` UNIQUE, `password_hash`                               |                                                                                 |
| `categories`               | `category_id`, `category_name`, `normalized_name`, `created_by`                 | partial unique index on `normalized_name WHERE deleted_at IS NULL`              |
| `products`                 | `product_id`, `product_name`, `image_url`, `price`, `category_id`, `created_by` | belongs to exactly one category                                                 |
| `bulk_uploads`             | `upload_id`, `status`, file metadata, progress counters                         | status enum below                                                               |
| `bulk_upload_failed_items` | `upload_id`, `row_number`, `failure_reasons` (text[]), `raw_data` (JSONB)       | one row per failed CSV row; **all** validation problems for that row are listed |

All tables use UUID PKs and soft deletes (`deleted_at TIMESTAMP NULL`).

Relationships: User 1:N Category, User 1:N Product, Category 1:N Product.

---

## API overview

All routes are under `/api`. Everything except `auth/signup` and `auth/login` requires `Authorization: Bearer <token>`.

| Method         | Path                                 | Description                             |
| -------------- | ------------------------------------ | --------------------------------------- |
| POST           | `/api/auth/signup`                   | Register, returns JWT                   |
| POST           | `/api/auth/login`                    | Login, returns JWT                      |
| POST           | `/api/auth/logout`                   | Acknowledge logout (client drops token) |
| GET            | `/api/auth/me`                       | Current user                            |
| GET/POST       | `/api/categories`                    | List / create                           |
| GET/PUT/DELETE | `/api/categories/:id`                | Read / update / soft-delete (owner)     |
| GET/POST       | `/api/products`                      | List (page/search/filter/sort) / create |
| GET/PUT/DELETE | `/api/products/:id`                  | Read / update / soft-delete (owner)     |
| POST           | `/api/bulk-uploads`                  | Upload CSV → `202` + `uploadId`         |
| GET            | `/api/bulk-uploads/:id`              | Poll status & progress                  |
| GET            | `/api/bulk-uploads/:id/failed-items` | Row-level failures                      |
| GET            | `/api/reports/products`              | **Streamed** CSV download               |

**Standard response envelope:** `{ "success": true, "message": "...", "data": ..., "meta": {...} }`.
Errors: `{ "success": false, "message": "...", "errors": [...] }`.

**Behavior notes:**

- **Price** must be `>= 0` (zero allowed for free items; negatives rejected) — enforced in the Product API and the bulk-upload validator.
- **Soft-delete semantics:** acting on a record that never existed returns `404 Not Found`; acting on one that was already soft-deleted returns `410 Gone` with `"… has already been deleted"` (applies to GET/PUT/DELETE on categories and products).

---

## Bulk CSV upload

Required headers: `productName, price, imageUrl, categoryName`. Limit: 20 MB, `.csv` only.

Flow:

1. `POST /api/bulk-uploads` (multipart `file`). File type, size, and headers are validated **before** any job is created.
2. A `BulkUpload` row is created with status `NOT_STARTED` and the **`uploadId` is returned immediately (HTTP 202)**.
3. A background task streams the CSV and processes it in batches (`BULK_BATCH_SIZE`, default 500), with stream pause/resume for backpressure. Valid rows are bulk-inserted; missing categories are auto-created (owned by the uploader); invalid rows are stored in `bulk_upload_failed_items` with **every** validation problem for the row collected into `failure_reasons` (e.g. a row with a bad price _and_ a missing category reports both at once).
4. Poll `GET /api/bulk-uploads/:id`.

**Statuses:** `NOT_STARTED → IN_PROGRESS → SUCCESS | PARTIAL_SUCCESS | FAILED`

- `PARTIAL_SUCCESS` — job completed with one or more row-level failures.
- `FAILED` — job failed unexpectedly (DB unavailable, unreadable file, server exception).

---

## CSV report streaming (Option A — `pg-query-stream`)

`GET /api/reports/products` streams matching rows **directly from a PostgreSQL server-side cursor** into the CSV response:

```
[pg-query-stream cursor]  →  [fast-csv format]  →  [HTTP response]
         readable                transform              writable
              └──────────── backpressure ────────────────┘
```

- Rows are fetched from the DB in batches of `REPORT_CURSOR_BATCH_SIZE` (default 500) — never the whole table.
- If the client downloads slowly, the response writable fills, pausing the CSV transform, which pauses the DB cursor. **Memory stays flat regardless of result size.**
- The pooled `pg` client is always released in the `pipeline` callback; a client abort (`req 'close'`) destroys the cursor so the DB stops reading.
- Filters: `categoryId`, `productId`, `from`, `to`, `minPrice`, `maxPrice`, `limit` (capped at `REPORT_MAX_ROWS`).

> Prisma buffers entire result sets in JS memory, so the report endpoint deliberately drops to the raw `pg` driver for true streaming. Everything else uses Prisma.

Example:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/reports/products?minPrice=10&limit=50000" -o products.csv
```

---

## Testing

```bash
npm test              # unit suite (no database required)
npm run test:coverage # with coverage report
```

The unit suite mocks the repository layer, so it runs without a database or `prisma generate`. It covers auth/category/product service logic, ownership rules, pagination, CSV row validation, and the report SQL builder.

> The 80% coverage **target** assumes the DB-backed integration tests (Supertest against a test PostgreSQL database) are also run. Configure a separate test `DATABASE_URL`, run `prisma migrate deploy`, then add HTTP-level tests under `tests/`.

---

## Load testing

A dependency-free harness lives in `loadtest/` (uses Node's built-in `fetch`, `FormData`, and `fs.openAsBlob` — nothing to install).

**1. Generate a CSV** (streamed to disk; reused by all virtual users):

```bash
npm run loadtest:gen -- --rows 1000000 --invalid 0.05    # ~70 MB, 5% invalid rows
```

**2. Run the server.** Protected routes are limited **per authenticated user**, so many users no longer share one bucket. Only `/auth` is limited per IP — so for a run that signs up many users from one machine, raise that:

```bash
RATE_LIMIT_AUTH_MAX=100000 npm start     # per-IP /auth limit; per-user limit stays at default
```

**3. Fire concurrent uploads** — each user signs up → uploads → polls to completion:

```bash
npm run loadtest:run -- --users 1000 --concurrency 100 --csv loadtest/data/products.csv
```

Flags: `--users` (total uploads), `--concurrency` (in flight at once), `--poll`, `--timeout`, `--base`.

The runner reports: uploads ok/failed, terminal job statuses, total rows processed, overall **rows/sec**, and latency percentiles for **accept** (request → `202`), **end-to-end** (upload → terminal), and **server processing** (`startedAt → finishedAt`).

**Ramp up gradually** (`--users 50 → 100 → 250 → 500 …`) and watch where it degrades. While a run is in flight, monitor the server:

```bash
# Postgres connections in use (watch this approach max_connections, default 100)
psql -d product_management -c "SELECT count(*) FROM pg_stat_activity WHERE datname='product_management';"
```

plus host CPU/memory (Activity Monitor, or run the server with `node --inspect`).

> **Expected ceiling:** processing runs _inside_ the API event loop (`setImmediate`) and shares a small DB pool, so as concurrency climbs you'll see accept/poll latency rise (event-loop starvation) and throughput plateau. Reaching **1000 users × 1M rows** needs the queue/worker + `COPY` re-architecture noted below — the harness is how you measure the before/after.

## Postman

Import from `postman/`:

- `Product-Management-Assessment.postman_collection.json`
- `Product-Management-Assessment.postman_environment.json`

Folders: Authentication · Categories · Products · Bulk Upload · Reports.
A collection-level pre-request script attaches the bearer token automatically; test scripts save `accessToken`, `categoryId`, `productId`, and `uploadId` into the environment. A sample CSV lives in `postman/samples/products-sample.csv`.

---

## Environment variables

See `.env.example`. Key ones: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `MAX_UPLOAD_SIZE_MB`, `BULK_BATCH_SIZE`, `REPORT_CURSOR_BATCH_SIZE`, `REPORT_MAX_ROWS`, `RATE_LIMIT_*`.

## Future enhancements

RBAC · Redis/BullMQ job queue · S3 file storage · WebSockets for live upload progress · XLSX support · audit logs.
