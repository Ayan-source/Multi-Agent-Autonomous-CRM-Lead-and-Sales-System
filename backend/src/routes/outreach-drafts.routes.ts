import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createOutreachDraftsController } from "../controllers/outreach-drafts.controller.ts";
export function outreachDraftsRouter(database?: () => PrismaClient, model?: TextModel, embeddings?: () => KnowledgeEmbeddings) {
  const router = Router(); const controller = createOutreachDraftsController(database, model, embeddings);
  router.post("/leads/:leadId/outreach-drafts", controller.generate);
  router.get("/leads/:leadId/outreach-drafts", controller.list);
  router.get("/outreach-drafts/reviews", controller.queue);
  router.get("/outreach-drafts/:draftId", controller.detail);
  router.patch("/outreach-drafts/:draftId/review", controller.review);
  router.put("/outreach-drafts/:draftId/manual-reply", controller.manualReply);
  router.post("/outreach-drafts/:draftId/simulate", controller.simulate);
  router.get("/outreach-drafts/:draftId/simulation", controller.simulation);
  return router;
}
