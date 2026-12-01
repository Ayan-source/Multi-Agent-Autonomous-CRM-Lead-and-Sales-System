import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterContactsClient } from "../integrations/hunter-contacts.ts";
import { createContactSearchService, type ContactSearchOptions } from "../services/contact-search.service.ts";
import { contactImportInput, contactLookupRequest } from "../validators/contact-search.validation.ts";

export function createContactSearchController(database?: () => PrismaClient, client?: () => HunterContactsClient, options?: ContactSearchOptions) {
  const service = createContactSearchService(database, client, options);
  const detail: RequestHandler = async (req, res) => { res.json({ company: await service.detail(res.locals.user.id, String(req.params.prospectId)) }); };
  const latest: RequestHandler = async (req, res) => { res.json({ search: await service.latest(res.locals.user.id, String(req.params.prospectId)) }); };
  const lookup: RequestHandler = async (req, res) => {
    const { limit, refresh } = contactLookupRequest(req.body);
    const search = await service.lookup(res.locals.user.id, String(req.params.prospectId), limit, refresh);
    res.status(search.source === "cached" ? 200 : 201).json({ search });
  };
  const importContact: RequestHandler = async (req, res) => {
    const email = contactImportInput(req.body);
    res.json({ lead: await service.importReviewed(res.locals.user.id, String(req.params.searchId), email) });
  };
  const budget: RequestHandler = async (_req, res) => { res.json({ budget: await service.budget(res.locals.user.id) }); };
  return { detail, latest, lookup, importContact, budget };
}
