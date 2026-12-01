import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createResponsesController } from "../controllers/responses.controller.ts";
export function responsesRouter(database?: () => PrismaClient, model?: TextModel) {
  const router = Router(); const controller = createResponsesController(database, model);
  router.post("/leads/:leadId/responses", controller.submit);
  router.get("/leads/:leadId/responses", controller.list);
  router.get("/follow-up-items", controller.reviews);
  router.patch("/follow-up-items/:reviewId", controller.decide);
  return router;
}
