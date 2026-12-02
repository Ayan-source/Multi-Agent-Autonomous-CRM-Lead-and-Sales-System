import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid, leadInput, pagination, objectBody, InputError } from "../validators/crm.validation.ts";
import { createLeadsService } from "../services/leads.service.ts";
import { leadListFilter } from "../validators/dashboard-filters.validation.ts";
export function createLeadsController(database?: () => PrismaClient) {
  const service = createLeadsService(database);
  const list: RequestHandler = async (request, response) => {
    if (Object.keys(request.query).some(key => !["limit", "offset", "filter"].includes(key))) throw new InputError({ query: "Only limit, offset and filter are supported." });
    const { take, skip } = pagination(request.query);
    response.json(await service.list(response.locals.user.id, take, skip, leadListFilter(request.query.filter)));
  };
  const detail: RequestHandler = async (request, response) => {
    const lead = await service.find(response.locals.user.id, String(request.params.leadId));
    if (!lead) { response.status(404).json({ error: { code: "NOT_FOUND", message: "Lead not found." } }); return; }
    response.json({ lead });
  };
  const create: RequestHandler = async (request, response) => {
    const lead = await service.create(response.locals.user.id, leadInput(request.body));
    response.status(201).json({ lead });
  };
  const update: RequestHandler = async (request, response) => {
    const data = leadInput(request.body, true);
    const id = String(request.params.leadId);
    if (!isUuid(id)) { response.status(404).json({ error: { code: "NOT_FOUND", message: "Lead not found." } }); return; }
    response.json({ lead: await service.update(response.locals.user.id, id, data) });
  };
  const remove:RequestHandler=async(request,response)=>{
    if(request.body!==undefined&&Object.keys(objectBody(request.body)).length)throw new InputError({body:"Delete lead accepts no body fields."});
    if(!await service.remove(response.locals.user.id,String(request.params.leadId))){response.status(404).json({error:{code:"NOT_FOUND",message:"Lead not found."}});return;}
    response.status(204).end();
  };
  return { list, detail, create, update, remove };
}
