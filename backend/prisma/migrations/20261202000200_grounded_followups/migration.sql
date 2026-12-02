ALTER TABLE "outreach_drafts" ADD COLUMN "response_id" UUID;
ALTER TABLE "outreach_drafts" ADD CONSTRAINT "outreach_drafts_response_id_fkey" FOREIGN KEY ("response_id") REFERENCES "lead_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
