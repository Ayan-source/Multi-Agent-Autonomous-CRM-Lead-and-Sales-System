import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { InputError, isUuid, objectBody } from "../validators/crm.validation.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createIcpService, GenerationBusyError } from "../services/icp.service.ts";
export function createIcpController(database?: () => PrismaClient, model?: TextModel) {
  const service = createIcpService(database, model);
  const generate: RequestHandler = async (_request, response) => {
    try {
      const icp = await service.generate(response.locals.profile);
      response.status(201).json({ icp });
    } catch (error) {
      if (!(error instanceof GenerationBusyError)) throw error;
      response.status(429).json({ error: { code: "BUSY", message: "Generation is busy. Try again shortly." } });
    }
  };
  const list: RequestHandler = async (_request, response) => {
    response.json(await service.list(response.locals.profile));
  };
  const select: RequestHandler = async (request, response) => {
    const body = objectBody(request.body);
    if (Object.keys(body).length !== 1 || typeof body.icpId !== "string" || !isUuid(body.icpId)) throw new InputError({ icpId: "Supply one valid ICP ID." });
    const result = await service.select(response.locals.profile.id, body.icpId);
    if (!result) { response.status(404).json({ error: { code: "NOT_FOUND", message: "ICP does not belong to this profile." } }); return; }
    response.json(result);
  };
  return { generate, list, select };
}
