import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "../services/ai/model.ts";
import { createResponsesService } from "../services/responses.service.ts";
import { InputError, pagination } from "../validators/crm.validation.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createResponseDraftsService } from "../services/response-drafts.service.ts";
import { followUpPreparationInput } from "../validators/responses.validation.ts";
export function createResponsesController(database?: () => PrismaClient, model?: TextModel, embeddings?: () => KnowledgeEmbeddings) {
  const responseDrafts = createResponseDraftsService(database, model, embeddings);
  const service = createResponsesService(database, model, responseDrafts.prepare);
  const submit: RequestHandler = async (req, res) => { res.status(201).json({ response: await service.submit(res.locals.user.id, String(req.params.leadId), req.body), simulated: true }); };
  const list: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset"].includes(key))) throw new InputError({ query: "Only limit and offset are supported." });
    const { take, skip } = pagination(req.query); res.json(await service.list(res.locals.user.id, String(req.params.leadId), take, skip));
  };
  const reviews: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset", "status"].includes(key))) throw new InputError({ query: "Unsupported query field." });
    const status = req.query.status ?? "pending";
    if (typeof status !== "string" || !["pending", "approved", "rejected", "all"].includes(status)) throw new InputError({ status: "Choose a valid review status." });
    const { take, skip } = pagination(req.query); res.json(await service.reviews(res.locals.user.id, take, skip, status));
  };
  const decide: RequestHandler = async (req, res) => { res.json({ review: await service.decide(res.locals.user.id, String(req.params.reviewId), req.body) }); };
  const prepare: RequestHandler = async (req, res) => {
    const input = followUpPreparationInput(req.body);
    const draft = await responseDrafts.prepare(res.locals.user.id, String(req.params.responseId), input.retryDraftId);
    if (!draft) { res.status(404).json({ error: { code: "NOT_FOUND", message: "Eligible manual product reply not found." } }); return; }
    res.json({ draft });
  };
  return { submit, list, reviews, decide, prepare };
}
