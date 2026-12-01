BEGIN;
CREATE TABLE "qualifications" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "icp_id" UUID NOT NULL REFERENCES "icps"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "fingerprint" CHAR(64) NOT NULL,
  "rules_version" TEXT NOT NULL,
  "score" INTEGER NOT NULL CHECK ("score" BETWEEN 0 AND 100),
  "possible_score" INTEGER NOT NULL CHECK ("possible_score" BETWEEN "score" AND 100),
  "category" TEXT NOT NULL CHECK ("category" IN ('High Fit', 'Medium Fit', 'Low Fit')),
  "match_status" TEXT NOT NULL CHECK ("match_status" IN ('matched', 'uncertain', 'excluded')),
  "uncertain" BOOLEAN NOT NULL,
  "snapshot" JSONB NOT NULL,
  "source_run_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "qualifications_owner_id_lead_id_icp_id_fingerprint_key" ON "qualifications"("owner_id", "lead_id", "icp_id", "fingerprint");
CREATE INDEX "qualifications_owner_id_lead_id_created_at_idx" ON "qualifications"("owner_id", "lead_id", "created_at");
CREATE TABLE "review_items" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "qualification_id" UUID NOT NULL REFERENCES "qualifications"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'approved', 'rejected')),
  "reason" TEXT,
  "decided_by_id" UUID REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "decided_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "review_items_decision_check" CHECK (
    ("status" = 'pending' AND "reason" IS NULL AND "decided_by_id" IS NULL AND "decided_at" IS NULL)
    OR ("status" <> 'pending' AND "reason" IS NOT NULL AND length(btrim("reason")) BETWEEN 1 AND 1000 AND "decided_at" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "review_items_qualification_id_key" ON "review_items"("qualification_id");
CREATE INDEX "review_items_owner_id_status_created_at_idx" ON "review_items"("owner_id", "status", "created_at");
COMMIT;
