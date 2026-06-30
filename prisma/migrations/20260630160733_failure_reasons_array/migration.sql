-- Convert bulk_upload_failed_items.failure_reason (TEXT) into
-- failure_reasons (TEXT[]), preserving every existing value by wrapping each
-- single reason in a one-element array.

-- 1. Add the new array column (nullable, matching Prisma's scalar-list mapping).
ALTER TABLE "bulk_upload_failed_items" ADD COLUMN "failure_reasons" TEXT[];

-- 2. Backfill existing rows: old single reason -> one-element array.
UPDATE "bulk_upload_failed_items"
  SET "failure_reasons" = ARRAY["failure_reason"]
  WHERE "failure_reason" IS NOT NULL;

-- 3. Drop the old column.
ALTER TABLE "bulk_upload_failed_items" DROP COLUMN "failure_reason";
