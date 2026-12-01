import type { ErrorRequestHandler, RequestHandler } from "express";
import { InputError } from "../validators/crm.validation.ts";
import { ModelError } from "../services/ai/model.ts";
import { HunterError } from "../integrations/hunter-discover.ts";
import { CompanySearchNotFoundError } from "../services/company-search.service.ts";
import { SearchBudgetError } from "../services/discovery-budget.service.ts";
import { VerificationConflictError } from "../services/email-verification.service.ts";
import { QualificationConflictError } from "../services/qualifications.service.ts";
import { ReviewConflictError } from "../services/reviews.service.ts";
import { KnowledgeConflictError } from "../services/knowledge-documents.service.ts";
import { EmbeddingError } from "../services/ai/embeddings.ts";
import { EmbeddingBusyError } from "../services/knowledge-index.service.ts";
import { WorkflowConflictError } from "../services/workflows.service.ts";
import { OutreachConflictError } from "../services/outreach-drafts.service.ts";

const requestNotFound: RequestHandler = (_request, response) => {
  response.status(404).json({
    error: { code: "NOT_FOUND", message: "Route not found." },
  });
};

const requestError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof WorkflowConflictError || error instanceof OutreachConflictError) {
    response.status(409).json({ error: { code: error instanceof OutreachConflictError ? "OUTREACH_CONFLICT" : "WORKFLOW_CONFLICT", message: error.message } }); return;
  }
  if (error instanceof EmbeddingError || error instanceof EmbeddingBusyError) {
    response.status(error instanceof EmbeddingBusyError ? 429 : 503).json({ error: { code: "EMBEDDINGS_UNAVAILABLE", message: error.message } }); return;
  }
  if (error instanceof KnowledgeConflictError) {
    response.status(409).json({ error: { code: "KNOWLEDGE_CONFLICT", message: error.message } }); return;
  }
  if (error instanceof QualificationConflictError || error instanceof ReviewConflictError) {
    response.status(409).json({ error: { code: "REVIEW_CONFLICT", message: error.message } }); return;
  }
  if (error instanceof VerificationConflictError) {
    response.status(409).json({ error: { code: "LEAD_CHANGED", message: error.message } }); return;
  }
  if (error instanceof CompanySearchNotFoundError) {
    response.status(404).json({ error: { code: "NOT_FOUND", message: error.message } }); return;
  }
  if (error instanceof SearchBudgetError) {
    response.status(429).json({ error: { code: "SEARCH_ALLOWANCE_EXHAUSTED", message: error.message } }); return;
  }
  if (error instanceof HunterError) {
    const status = error.code === "PROCESSING_RESTRICTED" ? 451 : ["RATE_LIMITED", "LIMIT_REACHED"].includes(error.code) ? 429 : error.code === "INVALID_QUERY" ? 400 : error.code === "INVALID_RESPONSE" ? 502 : 503;
    response.status(status).json({ error: { code: error.code, message: error.message } }); return;
  }
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "P2002") {
      response.status(409).json({ error: { code: "DUPLICATE", message: "A record with this email or source key already exists.", fields: { email: "This email is already stored." } } });
      return;
    }
    if (error.code === "P2025") {
      response.status(404).json({ error: { code: "NOT_FOUND", message: "Record not found." } });
      return;
    }
  }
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

