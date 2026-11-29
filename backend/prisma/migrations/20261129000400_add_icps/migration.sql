-- AlterTable
ALTER TABLE "business_profiles" ADD COLUMN     "selected_icp_id" UUID;

-- CreateTable
CREATE TABLE "icps" (
    "id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "content" JSONB NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "model_version" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "icps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "icps_profile_id_created_at_idx" ON "icps"("profile_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "icps_id_profile_id_key" ON "icps"("id", "profile_id");

-- AddForeignKey
ALTER TABLE "icps" ADD CONSTRAINT "icps_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "business_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
