ALTER TABLE "workflow_runs" ADD COLUMN "prepare_outreach" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "outreach_drafts" ADD COLUMN "model_calls" INTEGER NOT NULL DEFAULT 0 CHECK ("model_calls" BETWEEN 0 AND 1);
