import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createOutreachDraftsService } from "../services/outreach-drafts.service.ts";
import { createKnowledgeRetrievalService } from "../services/knowledge-retrieval.service.ts";
import { reviewDecisionInput } from "../validators/qualifications.validation.ts";
import { InputError, pagination } from "../validators/crm.validation.ts";
import { objectBody } from "../validators/crm.validation.ts";
import { createSimulatedContactService } from "../services/simulated-contact.service.ts";
import { createCampaignKnowledgeService } from "../services/campaign-knowledge.service.ts";
export function createOutreachDraftsController(database?: () => PrismaClient, model?: TextModel, embeddings?: () => KnowledgeEmbeddings) {
  const service = createOutreachDraftsService(database, model, createKnowledgeRetrievalService(database, embeddings), createCampaignKnowledgeService(database, embeddings).prepare);
  const contact = createSimulatedContactService(database);
  const generate: RequestHandler = async (req, res) => { res.status(201).json({ draft: await service.generate(res.locals.user.id, String(req.params.leadId), req.body) }); };
  const detail: RequestHandler = async (req, res) => { res.json({ draft: await service.detail(res.locals.user.id, String(req.params.draftId)) }); };
  const queue: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset"].includes(key))) throw new InputError({ query: "Only limit and offset are supported." });
    const { take, skip } = pagination(req.query); res.json(await service.reviewQueue(res.locals.user.id, take, skip));
  };
  const list: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset"].includes(key))) throw new InputError({ query: "Only limit and offset are supported." });
    const { take, skip } = pagination(req.query); res.json(await service.list(res.locals.user.id, String(req.params.leadId), take, skip));
  };
  const review: RequestHandler = async (req, res) => { const { decision, reason } = reviewDecisionInput(req.body); res.json({ draft: await service.review(res.locals.user.id, String(req.params.draftId), decision, reason) }); };
  const manualReply: RequestHandler = async (req, res) => { res.json({ draft: await service.saveManualReply(res.locals.user.id, String(req.params.draftId), req.body) }); };
  const simulate: RequestHandler = async (req, res) => {
    if (Object.keys(objectBody(req.body ?? {})).length) throw new InputError({ body: "Simulated contact takes no message or recipient fields." });
    res.json({ activity: await contact.simulate(res.locals.user.id, String(req.params.draftId)), simulated: true });
  };
  const simulation: RequestHandler = async (req, res) => { res.json({ activity: await contact.detail(res.locals.user.id, String(req.params.draftId)) }); };
  return { generate, detail, queue, list, review, manualReply, simulate, simulation };
}
