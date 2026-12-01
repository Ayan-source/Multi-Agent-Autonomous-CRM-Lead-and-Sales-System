import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterVerificationClient } from "../integrations/hunter-verification.ts";
import type { EmailVerificationOptions } from "../services/email-verification.service.ts";
import { createEmailVerificationController } from "../controllers/email-verification.controller.ts";

export function emailVerificationRouter(database?: () => PrismaClient, client?: () => HunterVerificationClient, options?: EmailVerificationOptions) {
  const router = Router();
  const controller = createEmailVerificationController(database, client, options);
  router.get("/email-verifications/budget", controller.budget);
  router.get("/leads/:leadId/verification", controller.latest);
  router.post("/leads/:leadId/verification", controller.verify);
  return router;
}
