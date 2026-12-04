-- Move the weekly measurement weights into WeightEntry (the single source of truth
-- for weight from now on), then drop the column from BodyMeasurement.

-- 1. Copy: one row per user per day. If a day has several measurements, the latest
--    one wins. A daily weigh-in already logged for that day is kept (DO NOTHING).
INSERT INTO "WeightEntry" ("id", "userId", "createdAt", "updatedAt", "date", "weight")
SELECT DISTINCT ON ("userId", "date"::date)
    gen_random_uuid()::text,
    "userId",
    "createdAt",
    CURRENT_TIMESTAMP,
    "date"::date,
    "weight"
FROM "BodyMeasurement"
ORDER BY "userId", "date"::date, "createdAt" DESC
ON CONFLICT ("userId", "date") DO NOTHING;

-- 2. Drop the now-duplicated column.
ALTER TABLE "BodyMeasurement" DROP COLUMN "weight";
