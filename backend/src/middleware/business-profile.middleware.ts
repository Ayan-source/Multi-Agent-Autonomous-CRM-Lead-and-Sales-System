import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createBusinessProfilesService } from "../services/business-profiles.service.ts";
export function requireOwnedProfile(database?: () => PrismaClient): RequestHandler {
  const service = createBusinessProfilesService(database);
  return async (request, response, next) => {
    const profile = await service.findOwned(String(request.params.profileId), response.locals.user.id);
    if (!profile) { response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } }); return; }
    response.locals.profile = profile;
    next();
  };
}
