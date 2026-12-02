import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createResponsesController } from "../controllers/responses.controller.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
export function responsesRouter(database?: () => PrismaClient, model?: TextModel, embeddings?: () => KnowledgeEmbeddings) {
  const router = Router(); const controller = createResponsesController(database, model, embeddings);
  router.post("/leads/:leadId/responses", controller.submit);
  router.get("/leads/:leadId/responses", controller.list);
  router.post("/responses/:responseId/follow-up", controller.prepare);
  router.get("/follow-up-items", controller.reviews);
  router.patch("/follow-up-items/:reviewId", controller.decide);
  return router;
}
