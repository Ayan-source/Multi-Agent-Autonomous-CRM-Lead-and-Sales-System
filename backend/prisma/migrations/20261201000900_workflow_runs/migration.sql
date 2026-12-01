BEGIN;
CREATE TABLE "workflow_runs" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "profile_id" UUID NOT NULL REFERENCES "business_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'queued' CHECK ("status" IN ('queued', 'running', 'paused', 'completed', 'failed')),
  "state" JSONB NOT NULL,
  "allow_external_research" BOOLEAN NOT NULL DEFAULT false,
  "resume_version" INTEGER NOT NULL DEFAULT 0 CHECK ("resume_version" >= 0),
  "lease_token" UUID,
  "lease_until" TIMESTAMPTZ(3),
  "error_code" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workflow_runs_lease_check" CHECK (("lease_token" IS NULL) = ("lease_until" IS NULL))
);
CREATE INDEX "workflow_runs_owner_id_created_at_idx" ON "workflow_runs"("owner_id", "created_at");
CREATE INDEX "workflow_runs_status_lease_until_idx" ON "workflow_runs"("status", "lease_until");
CREATE TABLE "workflow_events" (
  "id" UUID NOT NULL PRIMARY KEY,
  "run_id" UUID NOT NULL REFERENCES "workflow_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "event_key" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "details" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "workflow_events_run_id_event_key_key" ON "workflow_events"("run_id", "event_key");
CREATE INDEX "workflow_events_run_id_created_at_idx" ON "workflow_events"("run_id", "created_at");
COMMIT;
