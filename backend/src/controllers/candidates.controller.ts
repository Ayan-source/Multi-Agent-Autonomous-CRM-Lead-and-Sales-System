import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCandidatesService } from "../services/candidates.service.ts";
import { candidateQuery } from "../validators/candidates.validation.ts";

export function createCandidatesController(database?: () => PrismaClient) {
  const service = createCandidatesService(database);
  const list: RequestHandler = async (req, res) => {
    const { take, skip } = candidateQuery(req.query);
    res.json(await service.list(res.locals.user.id, String(req.params.icpId), take, skip));
  };
  return { list };
}
