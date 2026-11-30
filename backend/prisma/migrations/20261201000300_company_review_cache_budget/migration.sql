BEGIN;

-- AlterTable
ALTER TABLE "company_searches" ADD COLUMN     "criteria_hash" CHAR(64),
ADD COLUMN     "expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "icp_id" UUID,
ADD COLUMN     "profile_id" UUID,
ADD COLUMN     "request_limit" INTEGER;

-- CreateTable
CREATE TABLE "prospects" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "source_search_id" UUID,
    "domain" TEXT NOT NULL,
    "name" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'hunter',
    "source_evidence" JSONB NOT NULL,
    "retrieved_at" TIMESTAMPTZ(3) NOT NULL,
    "reviewed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prospects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discovery_usage" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "search_id" UUID,
    "status" TEXT NOT NULL DEFAULT 'reserved',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discovery_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prospects_owner_id_reviewed_at_idx" ON "prospects"("owner_id", "reviewed_at");

-- CreateIndex
CREATE UNIQUE INDEX "prospects_owner_id_domain_key" ON "prospects"("owner_id", "domain");

-- CreateIndex
CREATE UNIQUE INDEX "discovery_usage_search_id_key" ON "discovery_usage"("search_id");

-- CreateIndex
CREATE INDEX "discovery_usage_created_at_idx" ON "discovery_usage"("created_at");

-- CreateIndex
CREATE INDEX "discovery_usage_owner_id_created_at_idx" ON "discovery_usage"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "company_searches_owner_id_criteria_hash_expires_at_idx" ON "company_searches"("owner_id", "criteria_hash", "expires_at");

-- AddForeignKey
ALTER TABLE "company_searches" ADD CONSTRAINT "company_searches_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "business_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_searches" ADD CONSTRAINT "company_searches_icp_id_fkey" FOREIGN KEY ("icp_id") REFERENCES "icps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prospects" ADD CONSTRAINT "prospects_source_search_id_fkey" FOREIGN KEY ("source_search_id") REFERENCES "company_searches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_usage" ADD CONSTRAINT "discovery_usage_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discovery_usage" ADD CONSTRAINT "discovery_usage_search_id_fkey" FOREIGN KEY ("search_id") REFERENCES "company_searches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Count pre-existing live discovery snapshots conservatively in the app allowance.
INSERT INTO "discovery_usage" ("id", "owner_id", "search_id", "status", "created_at")
SELECT gen_random_uuid(), "owner_id", "id", 'succeeded', "retrieved_at"
FROM "company_searches" WHERE "provider" = 'hunter';

ALTER TABLE "discovery_usage" ADD CONSTRAINT "discovery_usage_status_check"
CHECK ("status" IN ('reserved', 'succeeded', 'failed'));

ALTER TABLE "prospects" ADD CONSTRAINT "prospects_domain_normalized_check"
CHECK ("domain" = lower(btrim("domain")) AND "domain" <> '');

COMMIT;
