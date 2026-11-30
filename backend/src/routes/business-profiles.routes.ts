import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createBusinessProfilesController } from "../controllers/business-profiles.controller.ts";
export function businessProfilesRouter(database?: () => PrismaClient) {
  const router = Router();
  const controller = createBusinessProfilesController(database);
  router.get("/business-profiles", controller.list);
  router.post("/business-profiles", controller.create);
  router.get("/business-profiles/:profileId", controller.detail);
  router.patch("/business-profiles/:profileId", controller.update);
  router.delete("/business-profiles/:profileId", controller.remove);
  return router;
}
