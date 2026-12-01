BEGIN;
CREATE TABLE "email_verifications" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lead_id" UUID NOT NULL REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "email" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "evidence" JSONB NOT NULL,
  "checked_at" TIMESTAMPTZ(3) NOT NULL,
  "provider_verified_at" TIMESTAMPTZ(3),
  "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "email_verifications_owner_id_lead_id_email_expires_at_idx" ON "email_verifications"("owner_id", "lead_id", "email", "expires_at");
CREATE INDEX "email_verifications_owner_id_lead_id_checked_at_idx" ON "email_verifications"("owner_id", "lead_id", "checked_at");
COMMIT;
