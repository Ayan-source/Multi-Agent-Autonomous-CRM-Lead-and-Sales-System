BEGIN;
ALTER TABLE "leads" ADD COLUMN "stage" TEXT NOT NULL DEFAULT 'new';
CREATE TABLE "lead_responses" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "activity_id" UUID NOT NULL REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "request_id" UUID NOT NULL, "input_hash" CHAR(64) NOT NULL, "email_hash" CHAR(64) NOT NULL, "text" TEXT NOT NULL,
  "classification" TEXT NOT NULL CHECK ("classification" IN ('interested', 'not_interested', 'follow_up_required', 'unsubscribe', 'review_needed')),
  "suggested_classification" TEXT, "evidence" TEXT, "model_version" TEXT, "source_run_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "lead_responses_owner_id_request_id_key" ON "lead_responses"("owner_id", "request_id");
CREATE INDEX "lead_responses_owner_id_lead_id_created_at_idx" ON "lead_responses"("owner_id", "lead_id", "created_at");
CREATE TABLE "follow_up_reviews" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "response_id" UUID NOT NULL REFERENCES "lead_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'approved', 'rejected')),
  "reason" TEXT, "decided_at" TIMESTAMPTZ(3), "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("status" = 'pending' OR ("reason" IS NOT NULL AND length(btrim("reason")) BETWEEN 1 AND 1000 AND "decided_at" IS NOT NULL))
);
CREATE UNIQUE INDEX "follow_up_reviews_response_id_key" ON "follow_up_reviews"("response_id");
CREATE INDEX "follow_up_reviews_owner_id_status_created_at_idx" ON "follow_up_reviews"("owner_id", "status", "created_at");
CREATE TABLE "opportunities" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "source_response_id" UUID NOT NULL REFERENCES "lead_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'open', "simulated" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "opportunities_source_response_id_key" ON "opportunities"("source_response_id");
CREATE UNIQUE INDEX "opportunities_owner_id_lead_id_key" ON "opportunities"("owner_id", "lead_id");
COMMIT;
