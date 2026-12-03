-- Historical custody is unknown: never infer that equipment was handed in.
ALTER TABLE jobs ADD COLUMN "equipmentReceived" BOOLEAN,
ADD COLUMN "deviceUnlockPattern" VARCHAR(9),
ADD CONSTRAINT jobs_unlock_pattern_check CHECK (
  "deviceUnlockPattern" IS NULL OR "deviceUnlockPattern" = '' OR "deviceUnlockPattern" ~ '^[1-9]{4,9}$'
);
