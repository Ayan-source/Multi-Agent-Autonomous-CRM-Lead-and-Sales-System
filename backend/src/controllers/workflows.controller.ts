import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createWorkflowsService } from "../services/workflows.service.ts";
import { InputError, pagination } from "../validators/crm.validation.ts";
import { workflowListFilter } from "../validators/dashboard-filters.validation.ts";

export function createWorkflowsController(database?: () => PrismaClient) {
  const service = createWorkflowsService(database);
  const start: RequestHandler = async (req, res) => { res.status(202).json({ run: await service.start(res.locals.user.id, req.body) }); };
  const detail: RequestHandler = async (req, res) => { res.json({ run: await service.detail(res.locals.user.id, String(req.params.runId)) }); };
  const resume: RequestHandler = async (req, res) => { res.status(202).json({ run: await service.resume(res.locals.user.id, String(req.params.runId), req.body) }); };
  const list: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset", "status"].includes(key))) throw new InputError({ query: "Only limit, offset and status are supported." });
    const { take, skip } = pagination(req.query); res.json(await service.list(res.locals.user.id, take, skip, workflowListFilter(req.query.status)));
  };
  return { start, detail, resume, list };
}
