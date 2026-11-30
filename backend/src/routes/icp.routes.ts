import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createIcpController } from "../controllers/icp.controller.ts";
import { requireOwnedProfile } from "../middleware/business-profile.middleware.ts";
export function icpRouter(database?: () => PrismaClient, model?: TextModel) {
  const router = Router();
  const controller = createIcpController(database, model);
  router.use("/business-profiles/:profileId", requireOwnedProfile(database));
  router.post("/business-profiles/:profileId/icps", controller.generate);
  router.get("/business-profiles/:profileId/icps", controller.list);
  router.patch("/business-profiles/:profileId/selected-icp", controller.select);
  return router;
}
