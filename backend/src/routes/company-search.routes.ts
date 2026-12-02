import { Router } from "express";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { HunterClient } from "../integrations/hunter-discover.ts";
import { createCompanySearchController } from "../controllers/company-search.controller.ts";
import type { CompanySearchOptions } from "../services/company-search.service.ts";
export function companySearchRouter(database?: () => PrismaClient, client?: () => HunterClient, options?: CompanySearchOptions) {
  const router = Router();
  const controller = createCompanySearchController(database, client, options);
  router.post("/company-searches", controller.search);
  router.get("/company-searches", controller.latest);
  router.get("/company-searches/budget", controller.budget);
  router.get("/company-searches/:searchId", controller.detail);
  router.post("/company-searches/:searchId/companies", controller.save);
  router.post("/company-searches/:searchId/companies/bulk", controller.saveAll);
  router.get("/prospects", controller.companies);
  return router;
}
