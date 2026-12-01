import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createWorkflowsController } from "../controllers/workflows.controller.ts";
export function workflowsRouter(database?: () => PrismaClient) {
  const router = Router(); const controller = createWorkflowsController(database);
  router.post("/workflows", controller.start);
  router.get("/workflows", controller.list);
  router.get("/workflows/:runId", controller.detail);
  router.post("/workflows/:runId/resume", controller.resume);
  return router;
}
