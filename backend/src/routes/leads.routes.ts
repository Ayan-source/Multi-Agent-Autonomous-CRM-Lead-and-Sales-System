import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createLeadsController } from "../controllers/leads.controller.ts";
export function leadsRouter(database?: () => PrismaClient) {
  const router = Router();
  const controller = createLeadsController(database);
  router.get("/leads", controller.list);
  router.get("/leads/:leadId", controller.detail);
  router.post("/leads", controller.create);
  router.patch("/leads/:leadId", controller.update);
  router.delete("/leads/:leadId", controller.remove);
  return router;
}
