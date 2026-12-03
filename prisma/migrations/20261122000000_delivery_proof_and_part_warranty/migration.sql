ALTER TABLE "job_parts" ADD COLUMN "warrantyDays" INTEGER, ADD COLUMN "warrantyCoverage" VARCHAR(1000),
ADD CONSTRAINT "job_parts_warranty_days_check" CHECK ("warrantyDays" IS NULL OR "warrantyDays" BETWEEN 0 AND 36500);
CREATE TABLE "pickup_challenges" (
  "id" TEXT PRIMARY KEY, "jobId" TEXT NOT NULL UNIQUE REFERENCES "jobs"("id") ON DELETE CASCADE,
  "codeHash" VARCHAR(64) NOT NULL, "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdById" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(), "consumedAt" TIMESTAMPTZ
);
CREATE TABLE "job_deliveries" (
  "id" TEXT PRIMARY KEY, "jobId" TEXT NOT NULL UNIQUE REFERENCES "jobs"("id") ON DELETE RESTRICT,
  "unpaidBalance" DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK ("unpaidBalance">=0),
  "recipientName" VARCHAR(160) NOT NULL, "method" VARCHAR(10) NOT NULL CHECK ("method" IN ('CODE','MANUAL')),
  "manualReason" VARCHAR(500), "document" JSONB NOT NULL, "documentHash" VARCHAR(64) NOT NULL,
  "signatureDataUrl" TEXT NOT NULL, "proofHash" VARCHAR(64) NOT NULL,
  "createdById" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT, "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "job_deliveries_manual_check" CHECK (("method"='CODE' AND "manualReason" IS NULL) OR ("method"='MANUAL' AND length("manualReason")>=10))
);
CREATE FUNCTION protect_job_delivery() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
RAISE EXCEPTION 'Delivery evidence is append-only' USING ERRCODE='23514'; END; $$;
CREATE TRIGGER job_delivery_immutable BEFORE UPDATE OR DELETE ON "job_deliveries" FOR EACH ROW EXECUTE FUNCTION protect_job_delivery();
-- Once a pickup code is issued, legacy status updates may not bypass proof.
CREATE FUNCTION require_pickup_delivery_proof() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
IF NEW.status='DELIVERED' AND OLD.status<>'DELIVERED'
  AND EXISTS (SELECT 1 FROM pickup_challenges WHERE "jobId"=NEW.id)
  AND NOT EXISTS (SELECT 1 FROM job_deliveries WHERE "jobId"=NEW.id)
THEN RAISE EXCEPTION 'Signed delivery evidence required' USING ERRCODE='23514'; END IF;
RETURN NEW; END; $$;
CREATE TRIGGER require_pickup_delivery_proof BEFORE UPDATE OF status ON jobs FOR EACH ROW EXECUTE FUNCTION require_pickup_delivery_proof();
