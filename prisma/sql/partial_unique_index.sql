-- Partial unique index for category names.
-- Enforces uniqueness of normalized_name ONLY among non-deleted rows, so a
-- soft-deleted category name can be reused. Run after `prisma migrate deploy`.
--
--   psql "$DATABASE_URL" -f prisma/sql/partial_unique_index.sql
--   (or `npm run db:index`)

CREATE UNIQUE INDEX IF NOT EXISTS categories_normalized_name_active_unique
  ON categories (normalized_name)
  WHERE deleted_at IS NULL;
