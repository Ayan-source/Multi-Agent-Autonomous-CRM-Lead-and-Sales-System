import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { profileInput } from "../validators/crm.validation.ts";
import { createBusinessProfilesService } from "../services/business-profiles.service.ts";
export function createBusinessProfilesController(database?: () => PrismaClient) {
  const service = createBusinessProfilesService(database);
  const create: RequestHandler = async (request, response) => {
    const data = profileInput(request.body);
    const profile = await service.create(response.locals.user.id, data);
    response.status(201).json({ profile });
  };
  const detail: RequestHandler = async (request, response) => {
    const profile = await service.findOwned(String(request.params.profileId), response.locals.user.id);
    if (!profile) { response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } }); return; }
    response.json({ profile });
  };
  return { create, detail };
}
