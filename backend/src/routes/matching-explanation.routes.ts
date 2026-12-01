import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createMatchingExplanationController } from "../controllers/matching-explanation.controller.ts";

export function matchingExplanationRouter(database?: () => PrismaClient, model?: TextModel) {
  const router = Router(); const controller = createMatchingExplanationController(database, model);
  router.post("/leads/:leadId/match-explanation", controller.explain);
  return router;
}
