import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid, pagination, profileInput } from "../validators/crm.validation.ts";
import { createBusinessProfilesService } from "../services/business-profiles.service.ts";
export function createBusinessProfilesController(database?: () => PrismaClient) {
  const service = createBusinessProfilesService(database);
  const list: RequestHandler = async (request, response) => {
    const { take, skip } = pagination(request.query);
    response.json(await service.listOwned(response.locals.user.id, take, skip));
  };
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
  const update: RequestHandler = async (request, response) => {
    const data = profileInput(request.body);
    const id = String(request.params.profileId);
    if (!isUuid(id)) { response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } }); return; }
    response.json({ profile: await service.updateOwned(id, response.locals.user.id, data) });
  };
  const remove: RequestHandler = async (request, response) => {
    const id = String(request.params.profileId);
    if (!isUuid(id) || !await service.deleteOwned(id, response.locals.user.id)) {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } }); return;
    }
    response.status(204).end();
  };
  return { list, create, detail, update, remove };
}
