import express from "express";
import type { PrismaClient } from "./generated/prisma/client.ts";
import type { TextModel } from "./services/ai/model.ts";
import type { AuthStore } from "./services/auth.service.ts";
import { authRouter } from "./routes/auth.routes.ts";
import { healthRouter } from "./routes/health.routes.ts";
import { leadsRouter } from "./routes/leads.routes.ts";
import { businessProfilesRouter } from "./routes/business-profiles.routes.ts";
import { icpRouter } from "./routes/icp.routes.ts";
import { companySearchRouter } from "./routes/company-search.routes.ts";
import type { HunterClient } from "./integrations/hunter-discover.ts";
import type { CompanySearchOptions } from "./services/company-search.service.ts";
import { requireSession } from "./middleware/auth.middleware.ts";
import { apiErrorHandler, apiNotFoundHandler } from "./middleware/error.middleware.ts";
export { apiErrorHandler, apiNotFoundHandler } from "./middleware/error.middleware.ts";

export function buildApp(store?: AuthStore, database?: () => PrismaClient, model?: TextModel, hunter?: () => HunterClient, searchOptions?: CompanySearchOptions) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  app.use(healthRouter());
  app.use("/api/auth", authRouter(store));
  app.use("/api", requireSession(store));
  app.use("/api", leadsRouter(database));
  app.use("/api", businessProfilesRouter(database));
  app.use("/api", icpRouter(database, model));
  app.use("/api", companySearchRouter(database, hunter, searchOptions));
  app.use(apiNotFoundHandler);
  app.use(apiErrorHandler);
  return app;
}
