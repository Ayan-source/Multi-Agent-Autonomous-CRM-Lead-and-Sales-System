import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createQualificationsService } from "../services/qualifications.service.ts";
import { qualificationInput } from "../validators/qualifications.validation.ts";
import { candidateQuery } from "../validators/candidates.validation.ts";

export function createQualificationsController(database?: () => PrismaClient) {
  const service = createQualificationsService(database);
  const qualify: RequestHandler = async (req, res) => { const { icpId } = qualificationInput(req.body); res.json({ qualification: await service.qualify(res.locals.user.id, String(req.params.leadId), icpId) }); };
  const list: RequestHandler = async (req, res) => { const { take, skip } = candidateQuery(req.query); res.json(await service.list(res.locals.user.id, String(req.params.leadId), take, skip)); };
  return { qualify, list };
}
