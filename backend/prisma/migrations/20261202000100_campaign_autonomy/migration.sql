ALTER TABLE "workflow_runs" ADD COLUMN "autonomous" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "workflow_runs" ADD COLUMN "target_lead_count" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_target_lead_count_range" CHECK ("target_lead_count" BETWEEN 1 AND 3);
