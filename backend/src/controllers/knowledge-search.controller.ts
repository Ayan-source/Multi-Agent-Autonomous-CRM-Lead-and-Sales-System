import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createKnowledgeRetrievalService } from "../services/knowledge-retrieval.service.ts";
import { knowledgeSearchInput } from "../validators/knowledge-search.validation.ts";
export function createKnowledgeSearchController(database?: () => PrismaClient, embeddings?: () => KnowledgeEmbeddings) {
  const service = createKnowledgeRetrievalService(database, embeddings);
  const search: RequestHandler = async (req, res) => { res.json({ result: await service.retrieveKnowledge(res.locals.user.id, knowledgeSearchInput(req.body)) }); };
  return { search };
}
