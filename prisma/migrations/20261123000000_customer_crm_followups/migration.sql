ALTER TABLE customers ADD COLUMN "crmNotes" TEXT NOT NULL DEFAULT '', ADD COLUMN "crmTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], ADD COLUMN "nextFollowUpAt" TIMESTAMPTZ;
CREATE INDEX customers_next_follow_up_idx ON customers("nextFollowUpAt") WHERE "nextFollowUpAt" IS NOT NULL;
