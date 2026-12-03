import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import type { TextModel } from "./ai/model.ts";
import type { KnowledgeEmbeddings } from "./ai/embeddings.ts";
import { createOutreachDraftsService, OutreachConflictError } from "./outreach-drafts.service.ts";
import { createKnowledgeRetrievalService } from "./knowledge-retrieval.service.ts";
import { createCampaignKnowledgeService } from "./campaign-knowledge.service.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { isSuppressed, suppressionHash } from "./suppression.service.ts";
import { generationInterrupted } from "../utils/draft-generation.ts";

/** Manual simulated replies use the same grounded draft/approval boundary as campaigns. */
export function createResponseDraftsService(database: () => PrismaClient = getDatabase, model?: TextModel, embeddings?: () => KnowledgeEmbeddings) {
  const drafts = createOutreachDraftsService(database, model, createKnowledgeRetrievalService(database, embeddings), createCampaignKnowledgeService(database, embeddings).prepare);
  return {
    async prepare(ownerId: string, responseId: string, retryDraftId?: string) {
      if (!isUuid(responseId)) throw new CompanySearchNotFoundError("Reply not found.");
      const response = await database().leadResponse.findFirst({ where: { id: responseId, ownerId, sourceRunId: null, classification: "product_question" }, include: { activity: true, followUpReview: true } });
      if (!response || response.followUpReview?.status === "pending") return null;
      const recipient = await database().lead.findFirst({ where: { id: response.leadId, ownerId }, select: { email: true } });
      if (!recipient || suppressionHash(recipient.email) !== response.emailHash || await isSuppressed(database(), ownerId, recipient.email)) throw new OutreachConflictError("This reply's recipient changed or opted out. Further response drafting is blocked.");
      const draftId = (response.activity.details as { draftId?: string }).draftId;
      const original = draftId ? await database().outreachDraft.findFirst({ where: { id: draftId, ownerId, leadId: response.leadId, status: "approved" }, select: { qualificationId: true } }) : null;
      if (!original) throw new OutreachConflictError("The original approved draft is not available for this reply.");
      const hash = createHash("sha256").update(JSON.stringify(retryDraftId ? ["manual-response-draft-retry-v1", ownerId, responseId, retryDraftId] : ["manual-response-draft-v1", ownerId, responseId])).digest("hex");
      const requestId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
      if (retryDraftId) {
        const previous = await database().outreachDraft.findFirst({ where: { id: retryDraftId, ownerId, responseId, sourceRunId: null } });
        if (!previous) throw new CompanySearchNotFoundError("Follow-up draft not found for this reply.");
        // Repeated explicit retry requests reuse the same child draft and model attempt.
        const child = await database().outreachDraft.findUnique({ where: { ownerId_requestId: { ownerId, requestId } } });
        if (child) return drafts.detail(ownerId, child.id);
        const latest = await database().outreachDraft.findFirst({ where: { ownerId, responseId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
        if (latest?.id !== previous.id || (!generationInterrupted(previous) && !["failed", "held"].includes(previous.status))) throw new OutreachConflictError("Only the latest failed, held or interrupted follow-up can be explicitly retried.");
        if (previous.status === "generating") await database().outreachDraft.updateMany({ where: { id: previous.id, ownerId, status: "generating", createdAt: previous.createdAt }, data: { status: "failed", errorCode: "generation_interrupted", subject: "Draft generation interrupted", body: "The previous attempt did not finish. A retry was explicitly requested." } });
      } else {
        const latest = await database().outreachDraft.findFirst({ where: { ownerId, responseId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
        if (latest) return drafts.detail(ownerId, latest.id);
      }
      return drafts.generate(ownerId, response.leadId, { requestId, qualificationId: original.qualificationId, responseId });
    },
  };
}
