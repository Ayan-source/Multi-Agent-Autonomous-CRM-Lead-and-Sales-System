import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCrmReportingService } from "../services/crm-reporting.service.ts";
import { InputError, pagination } from "../validators/crm.validation.ts";
export function createCrmReportingController(database?: () => PrismaClient) {
  const service = createCrmReportingService(database);
  const summary: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).length) throw new InputError({ query: "Dashboard summary takes no query fields." });
    res.json({ summary: await service.summary(res.locals.user.id) });
  };
  const activities: RequestHandler = async (req, res) => {
    if (Object.keys(req.query).some(key => !["limit", "offset"].includes(key))) throw new InputError({ query: "Only limit and offset are supported." });
    const { take, skip } = pagination(req.query);
    if (take > 50 || skip > 499 || skip + take > 500) throw new InputError({ query: "Use up to 50 events per page within the latest 500 events." });
    res.json(await service.activities(res.locals.user.id, String(req.params.leadId), take, skip));
  };
  return { summary, activities };
}
