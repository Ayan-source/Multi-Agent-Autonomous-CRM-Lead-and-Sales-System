import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCandidatesController } from "../controllers/candidates.controller.ts";

export function candidatesRouter(database?: () => PrismaClient) {
  const router = Router();
  const controller = createCandidatesController(database);
  router.get("/icps/:icpId/candidates", controller.list);
  return router;
}
