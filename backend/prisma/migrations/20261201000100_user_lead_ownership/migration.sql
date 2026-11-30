BEGIN;

-- DropIndex
DROP INDEX "leads_email_key";

-- DropIndex
DROP INDEX "leads_provider_source_key_key";

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "owner_id" UUID;

-- CreateIndex
CREATE INDEX "leads_owner_id_created_at_idx" ON "leads"("owner_id", "created_at");

-- CreateIndex
-- Preserve duplicate protection for unowned development fixtures as well.
CREATE UNIQUE INDEX "leads_owner_id_email_key" ON "leads"("owner_id", "email") NULLS NOT DISTINCT;

-- CreateIndex
CREATE UNIQUE INDEX "leads_owner_id_provider_source_key_key" ON "leads"("owner_id", "provider", "source_key");

CREATE UNIQUE INDEX "leads_unowned_provider_source_key_key" ON "leads"("provider", "source_key")
WHERE "owner_id" IS NULL AND "source_key" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
