import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createReviewsService } from "../services/reviews.service.ts";
import { reviewDecisionInput } from "../validators/qualifications.validation.ts";
import { InputError, pagination } from "../validators/crm.validation.ts";

export function createReviewsController(database?: () => PrismaClient) {
  const service = createReviewsService(database);
  const list: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset", "status"].includes(key))) throw new InputError({ query: "Only limit, offset and status are supported." });
    const status = req.query.status ?? "pending";
    if (typeof status !== "string" || !["pending", "approved", "rejected", "all"].includes(status)) throw new InputError({ status: "Choose pending, approved, rejected or all." });
    const { take, skip } = pagination(req.query); res.json(await service.list(res.locals.user.id, take, skip, status));
  };
  const decide: RequestHandler = async (req, res) => { const { decision, reason } = reviewDecisionInput(req.body); res.json({ review: await service.decide(res.locals.user.id, String(req.params.reviewId), decision, reason) }); };
  return { list, decide };
}
