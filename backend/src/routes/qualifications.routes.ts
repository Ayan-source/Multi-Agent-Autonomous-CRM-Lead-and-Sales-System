import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createQualificationsController } from "../controllers/qualifications.controller.ts";
export function qualificationsRouter(database?: () => PrismaClient) {
  const router = Router(); const controller = createQualificationsController(database);
  router.get("/leads/:leadId/qualifications", controller.list);
  router.post("/leads/:leadId/qualifications", controller.qualify);
  return router;
}
