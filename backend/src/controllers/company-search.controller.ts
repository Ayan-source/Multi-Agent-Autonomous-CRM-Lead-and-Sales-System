import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterClient } from "../integrations/hunter-discover.ts";
import { createCompanySearchService, type CompanySearchOptions } from "../services/company-search.service.ts";
import { companySearchRequest, reviewedCompanyInput } from "../validators/company-search-request.validation.ts";
import { InputError, pagination, objectBody } from "../validators/crm.validation.ts";
export function createCompanySearchController(database?: () => PrismaClient, client?: () => HunterClient, options?: CompanySearchOptions) {
  const service = createCompanySearchService(database, client, options);
  const search: RequestHandler = async (request, response) => {
    const input = companySearchRequest(request.body);
    const result = await service.searchForProfile(response.locals.user.id, input.profileId, input.limit, input.refresh);
    response.status(result.source === "cached" ? 200 : 201).json({ search: result });
  };
  const latest: RequestHandler = async (request, response) => {
    if (typeof request.query.profileId !== "string") throw new InputError({ profileId: "Choose a business profile." });
    response.json({ search: await service.latestForProfile(response.locals.user.id, request.query.profileId) });
  };
  const detail: RequestHandler = async (request, response) => {
    response.json({ search: await service.findOwned(response.locals.user.id, String(request.params.searchId)) });
  };
  const save: RequestHandler = async (request, response) => {
    const domain = reviewedCompanyInput(request.body);
    const company = await service.saveReviewed(response.locals.user.id, String(request.params.searchId), domain);
    response.json({ company });
  };
  const companies: RequestHandler = async (request, response) => {
    const { take, skip } = pagination(request.query);
    response.json(await service.listProspects(response.locals.user.id, take, skip));
  };
  const saveAll: RequestHandler = async (request, response) => {
    if (Object.keys(objectBody(request.body ?? {})).length) throw new InputError({ body: "Save all uses only the companies in this saved search." });
    response.json(await service.saveAllReviewed(response.locals.user.id, String(request.params.searchId)));
  };
  const budget: RequestHandler = async (_request, response) => {
    response.json({ budget: await service.budget(response.locals.user.id) });
  };
  return { search, latest, detail, save, saveAll, companies, budget };
}
