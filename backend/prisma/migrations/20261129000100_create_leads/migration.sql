BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "domain" TEXT NOT NULL,
    "name" TEXT,
    "industry" TEXT,
    "country" TEXT,
    "headcount" TEXT,
    "provider" TEXT NOT NULL,
    "source_key" TEXT,
    "source_evidence" JSONB,
    "retrieved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "source_key" TEXT,
    "company_id" UUID,
    "contact_name" TEXT,
    "email" TEXT NOT NULL,
    "country" TEXT,
    "industry" TEXT,
    "job_title" TEXT,
    "confidence" INTEGER,
    "source_evidence" JSONB,
    "retrieved_at" TIMESTAMPTZ(3),
    "verification_status" TEXT,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_domain_key" ON "companies"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "companies_provider_source_key_key" ON "companies"("provider", "source_key");

-- CreateIndex
CREATE UNIQUE INDEX "leads_email_key" ON "leads"("email");

-- CreateIndex
CREATE INDEX "leads_company_id_idx" ON "leads"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "leads_provider_source_key_key" ON "leads"("provider", "source_key");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "leads"
ADD CONSTRAINT "leads_email_normalized_check"
CHECK ("email" = lower(btrim("email")) AND "email" <> '');

ALTER TABLE "companies"
ADD CONSTRAINT "companies_domain_normalized_check"
CHECK ("domain" = lower(btrim("domain")) AND "domain" <> '');

COMMIT;
