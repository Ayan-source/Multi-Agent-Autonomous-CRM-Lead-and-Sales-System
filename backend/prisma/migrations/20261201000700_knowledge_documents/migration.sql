BEGIN;
CREATE TABLE "knowledge_documents" (
  "id" UUID NOT NULL PRIMARY KEY,
  "owner_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "profile_id" UUID NOT NULL REFERENCES "business_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "source_name" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "source_location" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "content_hash" CHAR(64) NOT NULL,
  "chunk_version" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "knowledge_documents_owner_id_profile_id_source_name_version_key" ON "knowledge_documents"("owner_id", "profile_id", "source_name", "version");
CREATE INDEX "knowledge_documents_owner_id_profile_id_created_at_idx" ON "knowledge_documents"("owner_id", "profile_id", "created_at");
CREATE TABLE "knowledge_chunks" (
  "id" CHAR(64) NOT NULL PRIMARY KEY,
  "document_id" UUID NOT NULL REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL CHECK ("position" >= 0),
  "text" TEXT NOT NULL,
  "start_offset" INTEGER NOT NULL CHECK ("start_offset" >= 0),
  "end_offset" INTEGER NOT NULL CHECK ("end_offset" > "start_offset"),
  CONSTRAINT "knowledge_chunk_length_check" CHECK (length("text") BETWEEN 1 AND 1000)
);
CREATE UNIQUE INDEX "knowledge_chunks_document_id_position_key" ON "knowledge_chunks"("document_id", "position");
COMMIT;
