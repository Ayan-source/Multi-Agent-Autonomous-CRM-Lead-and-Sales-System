BEGIN;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE "knowledge_embeddings" (
  "chunk_id" CHAR(64) NOT NULL REFERENCES "knowledge_chunks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "model_key" CHAR(64) NOT NULL,
  "model" TEXT NOT NULL,
  "revision" TEXT NOT NULL,
  "dimensions" INTEGER NOT NULL CHECK ("dimensions" = 384),
  "input_hash" CHAR(64) NOT NULL,
  "embedding" vector(384) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_embeddings_pkey" PRIMARY KEY ("chunk_id", "model_key")
);
CREATE INDEX "knowledge_embeddings_model_key_idx" ON "knowledge_embeddings"("model_key");
COMMIT;
