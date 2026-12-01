import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createKnowledgeIndexController } from "../controllers/knowledge-index.controller.ts";
export function knowledgeIndexRouter(database?: () => PrismaClient, embeddings?: () => KnowledgeEmbeddings) {
  const router = Router(); const controller = createKnowledgeIndexController(database, embeddings);
  router.get("/knowledge-documents/:documentId/index", controller.status);
  router.post("/knowledge-documents/:documentId/index", controller.ingest);
  return router;
}
