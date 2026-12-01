import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createKnowledgeDocumentsService } from "../services/knowledge-documents.service.ts";
import { knowledgeDocumentInput } from "../validators/knowledge.validation.ts";
import { candidateQuery } from "../validators/candidates.validation.ts";

export function createKnowledgeDocumentsController(database?: () => PrismaClient) {
  const service = createKnowledgeDocumentsService(database);
  const create: RequestHandler = async (req, res) => { res.json({ document: await service.create(res.locals.user.id, String(req.params.profileId), knowledgeDocumentInput(req.body)) }); };
  const list: RequestHandler = async (req, res) => { const { take, skip } = candidateQuery(req.query); res.json(await service.list(res.locals.user.id, String(req.params.profileId), take, skip)); };
  const detail: RequestHandler = async (req, res) => { res.json({ document: await service.detail(res.locals.user.id, String(req.params.documentId)) }); };
  const remove: RequestHandler = async (req, res) => { await service.remove(res.locals.user.id, String(req.params.documentId)); res.status(204).end(); };
  return { create, list, detail, remove };
}
