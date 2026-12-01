import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createKnowledgeSearchController } from "../controllers/knowledge-search.controller.ts";
export function knowledgeSearchRouter(database?: () => PrismaClient, embeddings?: () => KnowledgeEmbeddings) {
  const router = Router(); const controller = createKnowledgeSearchController(database, embeddings);
  router.post("/knowledge/search", controller.search);
  return router;
}
