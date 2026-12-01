import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterVerificationClient } from "../integrations/hunter-verification.ts";
import { createEmailVerificationService, type EmailVerificationOptions } from "../services/email-verification.service.ts";
import { emailVerificationRequest } from "../validators/email-verification.validation.ts";

export function createEmailVerificationController(database?: () => PrismaClient, client?: () => HunterVerificationClient, options?: EmailVerificationOptions) {
  const service = createEmailVerificationService(database, client, options);
  const latest: RequestHandler = async (req, res) => { res.json({ verification: await service.latest(res.locals.user.id, String(req.params.leadId)) }); };
  const verify: RequestHandler = async (req, res) => {
    const { refresh } = emailVerificationRequest(req.body);
    const verification = await service.verify(res.locals.user.id, String(req.params.leadId), refresh);
    res.status(verification.status === "pending" ? 202 : 200).json({ verification });
  };
  const budget: RequestHandler = async (_req, res) => { res.json({ budget: await service.budget(res.locals.user.id) }); };
  return { latest, verify, budget };
}
