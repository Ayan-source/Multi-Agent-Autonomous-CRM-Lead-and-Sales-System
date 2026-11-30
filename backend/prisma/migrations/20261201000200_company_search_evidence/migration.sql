BEGIN;

-- CreateTable
CREATE TABLE "company_searches" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'hunter',
    "criteria" JSONB NOT NULL,
    "evidence" JSONB NOT NULL,
    "retrieved_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_searches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "company_searches_owner_id_created_at_idx" ON "company_searches"("owner_id", "created_at");

-- AddForeignKey
ALTER TABLE "company_searches" ADD CONSTRAINT "company_searches_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
