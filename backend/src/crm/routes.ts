import { Router } from "express";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { InputError, isUuid, leadInput, pagination, profileInput } from "./validation.ts";

export const leadSelect = {
  id: true, email: true, contactName: true, country: true, industry: true, jobTitle: true,
  provider: true, confidence: true, verificationStatus: true, verifiedAt: true,
  retrievedAt: true, sourceEvidence: true, createdAt: true, updatedAt: true,
  company: { select: { id: true, name: true, domain: true, industry: true, country: true, headcount: true } },
} as const;
export function crmRouter(database: () => PrismaClient = getDatabase) {
  const router = Router();
  router.get("/leads", async (request, response) => {
    const { take, skip } = pagination(request.query);
    const rows = await database().lead.findMany({ take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: leadSelect });
    const hasMore = rows.length > take;
    response.json({ leads: rows.slice(0, take), nextOffset: hasMore ? skip + take : null });
  });
  router.get("/leads/:leadId", async (request, response) => {
    const id = request.params.leadId;
    const lead = isUuid(id) ? await database().lead.findUnique({ where: { id }, select: leadSelect }) : null;
    if (!lead) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Lead not found." } });
    response.json({ lead });
  });
  router.post("/leads", async (request, response) => {
    const data = leadInput(request.body);
    const lead = await database().lead.create({ data: { ...data, email: data.email!, provider: "manual" }, select: leadSelect });
    response.status(201).json({ lead });
  });
  router.patch("/leads/:leadId", async (request, response) => {
    const data = leadInput(request.body, true);
    if (!isUuid(request.params.leadId)) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Lead not found." } });
    // Changing an address invalidates any verification attached to the old address.
    const lead = await database().lead.update({ where: { id: request.params.leadId },
      data: { ...data, ...(data.email === undefined ? {} : { verificationStatus: null, verifiedAt: null, confidence: null }) }, select: leadSelect });
    response.json({ lead });
  });
  router.post("/business-profiles", async (request, response) => {
    const data = profileInput(request.body);
    const profile = await database().businessProfile.create({ data: { ...data, ownerId: response.locals.user.id } });
    response.status(201).json({ profile });
  });
  router.get("/business-profiles/:profileId", async (request, response) => {
    const id = request.params.profileId;
    const profile = isUuid(id) ? await database().businessProfile.findFirst({ where: { id, ownerId: response.locals.user.id } }) : null;
    if (!profile) return response.status(404).json({ error: { code: "NOT_FOUND", message: "Business profile not found." } });
    response.json({ profile });
  });
  router.use(((error, _request, response, next) => {
    if (error instanceof InputError) return response.status(400).json({ error: { code: "INVALID_INPUT", message: error.message, fields: error.fields } });
    if (error && typeof error === "object" && "code" in error) {
      if (error.code === "P2002") return response.status(409).json({ error: { code: "DUPLICATE", message: "A record with this email or source key already exists.", fields: { email: "This email is already stored." } } });
      if (error.code === "P2025") return response.status(404).json({ error: { code: "NOT_FOUND", message: "Record not found." } });
    }
    next(error);
  }) satisfies import("express").ErrorRequestHandler);
  return router;
}
