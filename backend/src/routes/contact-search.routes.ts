import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterContactsClient } from "../integrations/hunter-contacts.ts";
import type { ContactSearchOptions } from "../services/contact-search.service.ts";
import { createContactSearchController } from "../controllers/contact-search.controller.ts";

export function contactSearchRouter(database?: () => PrismaClient, client?: () => HunterContactsClient, options?: ContactSearchOptions) {
  const router = Router();
  const controller = createContactSearchController(database, client, options);
  router.get("/contact-searches/budget", controller.budget);
  router.get("/prospects/:prospectId", controller.detail);
  router.get("/prospects/:prospectId/contacts", controller.latest);
  router.post("/prospects/:prospectId/contacts", controller.lookup);
  router.post("/contact-searches/:searchId/leads", controller.importContact);
  return router;
}
