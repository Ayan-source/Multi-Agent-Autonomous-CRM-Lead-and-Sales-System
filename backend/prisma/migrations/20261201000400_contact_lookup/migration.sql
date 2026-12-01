BEGIN;
CREATE TABLE "contact_searches" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "prospect_id" UUID NOT NULL REFERENCES "prospects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "domain" TEXT NOT NULL,
  "request_limit" INTEGER NOT NULL CHECK ("request_limit" BETWEEN 1 AND 3),
  "evidence" JSONB NOT NULL,
  "retrieved_at" TIMESTAMPTZ(3) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "contact_searches_owner_id_prospect_id_expires_at_idx" ON "contact_searches"("owner_id", "prospect_id", "expires_at");
CREATE INDEX "contact_searches_owner_id_prospect_id_retrieved_at_idx" ON "contact_searches"("owner_id", "prospect_id", "retrieved_at");
CREATE TABLE "hunter_tool_usage" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('contacts', 'verification')),
  "status" TEXT NOT NULL DEFAULT 'reserved' CHECK ("status" IN ('reserved', 'succeeded', 'failed')),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "hunter_tool_usage_kind_created_at_idx" ON "hunter_tool_usage"("kind", "created_at");
CREATE INDEX "hunter_tool_usage_owner_id_kind_created_at_idx" ON "hunter_tool_usage"("owner_id", "kind", "created_at");
COMMIT;
