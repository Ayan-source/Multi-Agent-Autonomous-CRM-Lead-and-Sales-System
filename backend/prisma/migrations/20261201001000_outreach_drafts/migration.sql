BEGIN;
CREATE TABLE "outreach_drafts" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "qualification_id" UUID NOT NULL REFERENCES "qualifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "request_id" UUID NOT NULL,
  "source_run_id" UUID,
  "status" TEXT NOT NULL DEFAULT 'generating' CHECK ("status" IN ('generating', 'pending_review', 'held', 'approved', 'rejected', 'failed')),
  "subject" TEXT NOT NULL DEFAULT '', "body" TEXT NOT NULL DEFAULT '', "tone" TEXT NOT NULL DEFAULT 'professional',
  "grounding" JSONB NOT NULL,
  "source_fingerprint" CHAR(64) NOT NULL,
  "qualification_fingerprint" CHAR(64) NOT NULL,
  "model_version" TEXT,
  "prompt_version" TEXT NOT NULL,
  "error_code" TEXT,
  "review_reason" TEXT,
  "reviewed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("status" NOT IN ('approved', 'rejected')) OR ("review_reason" IS NOT NULL AND length(btrim("review_reason")) BETWEEN 1 AND 1000 AND "reviewed_at" IS NOT NULL))
);
CREATE UNIQUE INDEX "outreach_drafts_owner_id_request_id_key" ON "outreach_drafts"("owner_id", "request_id");
CREATE INDEX "outreach_drafts_owner_id_lead_id_created_at_idx" ON "outreach_drafts"("owner_id", "lead_id", "created_at");
CREATE TABLE "suppressions" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "email_hash" CHAR(64) NOT NULL,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "suppressions_owner_id_email_hash_key" ON "suppressions"("owner_id", "email_hash");
COMMIT;
