import { Router } from "express";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { InputError, isUuid, objectBody } from "../crm/validation.ts";
import { generateIcp } from "./icp.ts";
import { ModelError, type TextModel } from "./model.ts";

export function icpRouter(database: () => PrismaClient = getDatabase, model?: TextModel) {
  const router = Router();
  const pending = new Set<string>();
  router.use("/business-profiles/:profileId", async (request, response, next) => {
    const id = request.params.profileId;
    const profile = isUuid(id) ? await database().businessProfile.findFirst({ where: { id, ownerId: response.locals.user.id } }) : null;
    if (!profile) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } });
    response.locals.profile = profile;
    next();
  });
  router.post("/business-profiles/:profileId/icps", async (_request, response) => {
    const profile = response.locals.profile;
    if (!model) throw new ModelError();
    if (pending.has(profile.id) || pending.size >= 2) return response.status(429).json({ error: { code: "BUSY", message: "Generation is busy. Try again shortly." } });
    pending.add(profile.id);
    try {
      const generated = await generateIcp({ description: profile.description, targetIndustries: profile.targetIndustries, regions: profile.regions, companySize: profile.companySize, notes: profile.notes }, model);
      const icp = await database().icp.create({ data: { profileId: profile.id, ...generated, content: { ...generated.content } } });
      response.status(201).json({ icp });
    } finally { pending.delete(profile.id); }
  });
  router.get("/business-profiles/:profileId/icps", async (_request, response) => {
    const profile = response.locals.profile;
    const icps = await database().icp.findMany({ where: { profileId: profile.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100 });
    response.json({ icps, selectedIcpId: profile.selectedIcpId });
  });
  router.patch("/business-profiles/:profileId/selected-icp", async (request, response) => {
    const body = objectBody(request.body);
    if (Object.keys(body).length !== 1 || typeof body.icpId !== "string" || !isUuid(body.icpId)) throw new InputError({ icpId: "Supply one valid ICP ID." });
    const profile = response.locals.profile;
    const icpId = body.icpId;
    const icp = await database().icp.findFirst({ where: { id: icpId, profileId: profile.id } });
    if (!icp) return response.status(404).json({ error: { code: "NOT_FOUND", message: "ICP does not belong to this profile." } });
    await database().businessProfile.update({ where: { id: profile.id }, data: { selectedIcpId: icpId } });
    response.json({ selectedIcpId: icpId });
  });
  return router;
}
