import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { authRouter, requireSession, type AuthStore } from "./auth/http.ts";
import { crmRouter } from "./crm/routes.ts";
import type { PrismaClient } from "./generated/prisma/client.ts";
import { InputError } from "./crm/validation.ts";
import { icpRouter } from "./ai/icp-routes.ts";
import { ModelError, type TextModel } from "./ai/model.ts";

const requestNotFound: RequestHandler = (_request, response) => {
  response.status(404).json({
    error: { code: "NOT_FOUND", message: "Route not found." },
  });
};

const requestError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof InputError) {
    response.status(400).json({ error: { code: "INVALID_INPUT", message: error.message, fields: error.fields } });
    return;
  }
  if (error instanceof ModelError) {
    response.status(503).json({ error: { code: "MODEL_UNAVAILABLE", message: error.message } });
    return;
  }
  const type =
    typeof error === "object" && error !== null && "type" in error
      ? (error as { type?: unknown }).type
      : undefined;

  if (type === "entity.parse.failed") {
    response.status(400).json({
      error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
    });
    return;
  }

  if (type === "entity.too.large") {
    response.status(413).json({
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds the 100 KB limit." },
    });
    return;
  }

  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred." },
  });
};

export { requestError as apiErrorHandler, requestNotFound as apiNotFoundHandler };

export function buildApp(store?: AuthStore, database?: () => PrismaClient, model?: TextModel) {
  const app = express();

  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.use("/api/auth", authRouter(store));
  app.use("/api", requireSession(store));
  app.use("/api", crmRouter(database));
  app.use("/api", icpRouter(database, model));

  app.use(requestNotFound);
  app.use(requestError);

  return app;
}
