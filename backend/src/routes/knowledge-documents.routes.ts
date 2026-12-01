import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createKnowledgeDocumentsController } from "../controllers/knowledge-documents.controller.ts";
export function knowledgeDocumentsRouter(database?: () => PrismaClient) {
  const router = Router(); const controller = createKnowledgeDocumentsController(database);
  router.get("/business-profiles/:profileId/knowledge-documents", controller.list);
  router.post("/business-profiles/:profileId/knowledge-documents", controller.create);
  router.get("/knowledge-documents/:documentId", controller.detail);
  router.delete("/knowledge-documents/:documentId", controller.remove);
  return router;
}
