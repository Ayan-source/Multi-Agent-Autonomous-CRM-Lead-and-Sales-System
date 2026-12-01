import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createMatchingExplanationService } from "../services/matching-explanation.service.ts";
import { GenerationBusyError } from "../services/icp.service.ts";
import { qualificationInput } from "../validators/qualifications.validation.ts";

export function createMatchingExplanationController(database?: () => PrismaClient, model?: TextModel) {
  const service = createMatchingExplanationService(database, model);
  const explain: RequestHandler = async (req, res) => {
    const { icpId } = qualificationInput(req.body);
    try { res.json(await service.explain(res.locals.user.id, String(req.params.leadId), icpId)); }
    catch (error) {
      if (!(error instanceof GenerationBusyError)) throw error;
      res.status(429).json({ error: { code: "BUSY", message: "Explanation generation is busy. Try again shortly." } });
    }
  };
  return { explain };
}
