import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCrmReportingController } from "../controllers/crm-reporting.controller.ts";
export function crmReportingRouter(database?: () => PrismaClient) {
  const router = Router(); const controller = createCrmReportingController(database);
  router.get("/leads/:leadId/activities", controller.activities);
  router.get("/dashboard/summary", controller.summary);
  return router;
}
