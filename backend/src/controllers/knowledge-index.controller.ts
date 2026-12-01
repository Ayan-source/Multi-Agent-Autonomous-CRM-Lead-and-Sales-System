import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { KnowledgeEmbeddings } from "../services/ai/embeddings.ts";
import { createKnowledgeIndexService } from "../services/knowledge-index.service.ts";
import { InputError, objectBody } from "../validators/crm.validation.ts";

export function createKnowledgeIndexController(database?: () => PrismaClient, embeddings?: () => KnowledgeEmbeddings) {
  const service = createKnowledgeIndexService(database, embeddings);
  const status: RequestHandler = async (req, res) => { res.json({ index: await service.status(res.locals.user.id, String(req.params.documentId)) }); };
  const ingest: RequestHandler = async (req, res) => {
    if (Object.keys(objectBody(req.body ?? {})).length) throw new InputError({ body: "No fields may be supplied. The saved owned document determines the passages and model." });
    res.json({ index: await service.ingest(res.locals.user.id, String(req.params.documentId)) });
  };
  return { status, ingest };
}
