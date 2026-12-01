import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { responseInput, followUpDecisionInput } from "../validators/responses.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { OutreachConflictError } from "./outreach-drafts.service.ts";
import { classifyReply, suggestReply } from "./ai/reply-classification.ts";
import type { TextModel } from "./ai/model.ts";
import { suppressionHash } from "./suppression.service.ts";
import { persistResponseOutcome } from "./crm-update.service.ts";

export function createResponsesService(database: () => PrismaClient = getDatabase, model?: TextModel) {
  const pendingSuggestions = new Set<string>();
  async function lead(ownerId: string, leadId: string) {
    const row = isUuid(leadId) ? await database().lead.findFirst({ where: { id: leadId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Lead not found."); return row;
  }
  return {
    async list(ownerId: string, leadId: string, take: number, skip: number) {
      const owned = await lead(ownerId, leadId);
      const rows = await database().leadResponse.findMany({ where: { ownerId, leadId }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: { followUpReview: true } });
      const contacts = await database().activity.findMany({ where: { leadId, lead: { ownerId }, type: "simulated_contact" }, take: 100, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, createdAt: true, details: true } });
      const suppressed = Boolean(await database().suppression.findUnique({ where: { ownerId_emailHash: { ownerId, emailHash: suppressionHash(owned.email) } }, select: { id: true } }));
      return { responses: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null, simulatedContacts: contacts, suppressed, stage: owned.stage };
    },
    async submit(ownerId: string, leadId: string, value: unknown) {
      const input = responseInput(value); const owned = await lead(ownerId, leadId);
      const inputHash = createHash("sha256").update(JSON.stringify([leadId, input.activityId, input.text])).digest("hex");
      const existing = await database().leadResponse.findUnique({ where: { ownerId_requestId: { ownerId, requestId: input.requestId } } });
      if (existing) { if (existing.inputHash !== inputHash) throw new OutreachConflictError("Use a new request ID for a different reply."); return existing; }
      const activity = await database().activity.findFirst({ where: { id: input.activityId, leadId, type: "simulated_contact", lead: { ownerId } } });
      if (!activity) throw new CompanySearchNotFoundError("Simulated contact not found for this lead.");
      const details = activity.details as { sourceRunId?: string | null; emailHash?: string };
      if (details.emailHash !== suppressionHash(owned.email)) throw new OutreachConflictError("The lead's email changed after this simulated contact. Use a current contact activity.");
      let response;
      try {
        response = await database().$transaction(async tx => {
          const locked = await tx.lead.updateMany({ where: { id: leadId, ownerId, updatedAt: owned.updatedAt }, data: { updatedAt: owned.updatedAt } });
          if (!locked.count) throw new OutreachConflictError("The lead changed. Reload before submitting this reply.");
          const row = await tx.leadResponse.create({ data: { ownerId, leadId, activityId: activity.id, requestId: input.requestId, inputHash,
            emailHash: suppressionHash(owned.email), text: input.text, classification: classifyReply(input.text), sourceRunId: details.sourceRunId ?? null } });
          await persistResponseOutcome(tx, row);
          return row;
        });
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
        const retry = await database().leadResponse.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId: input.requestId } } });
        if (retry.inputHash !== inputHash) throw new OutreachConflictError("This reply request ID is already used."); return retry;
      }
      // Save ambiguous text/review first. Optional model advice cannot approve outreach or undo suppression.
      if (response.classification === "review_needed" && !pendingSuggestions.has(ownerId) && pendingSuggestions.size < 2) {
        pendingSuggestions.add(ownerId);
        try {
          const suggestion = await suggestReply(input.text, model);
          if (suggestion) await database().leadResponse.updateMany({ where: { id: response.id, ownerId, classification: "review_needed", followUpReview: { status: "pending" } },
            data: { suggestedClassification: suggestion.classification, evidence: suggestion.evidence, modelVersion: suggestion.modelVersion } });
        } finally { pendingSuggestions.delete(ownerId); }
      }
      return database().leadResponse.findUniqueOrThrow({ where: { id: response.id } });
    },
    async reviews(ownerId: string, take: number, skip: number, status: string) {
      const rows = await database().followUpReview.findMany({ where: { ownerId, ...(status === "all" ? {} : { status }) }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { response: true, lead: { select: { contactName: true, email: true, stage: true } } } });
      return { reviews: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null };
    },
    async decide(ownerId: string, reviewId: string, value: unknown) {
      const input = followUpDecisionInput(value);
      const review = isUuid(reviewId) ? await database().followUpReview.findFirst({ where: { id: reviewId, ownerId }, include: { response: true } }) : null;
      if (!review) throw new CompanySearchNotFoundError("Reply review not found.");
      if (review.status !== "pending") {
        if (review.status !== input.decision || review.reason !== input.reason || (input.classification && review.response.classification !== input.classification)) throw new OutreachConflictError("This reply review already has a different decision.");
        return review;
      }
      if (input.decision === "approved" && review.response.classification === "review_needed" && !input.classification) throw new OutreachConflictError("Choose a resolved reply classification before approving this review.");
      const owned = await lead(ownerId, review.leadId);
      await database().$transaction(async tx => {
        const locked = await tx.lead.updateMany({ where: { id: owned.id, ownerId, updatedAt: owned.updatedAt }, data: { updatedAt: owned.updatedAt } });
        if (!locked.count) throw new OutreachConflictError("The lead changed. Reload before saving the review.");
        if (suppressionHash(owned.email) !== review.response.emailHash) throw new OutreachConflictError("The lead's email changed after this reply. Review the original recipient before proceeding.");
        const changed = await tx.followUpReview.updateMany({ where: { id: reviewId, ownerId, status: "pending" }, data: { status: input.decision, reason: input.reason, decidedAt: new Date() } });
        if (!changed.count) throw new OutreachConflictError("Another reply decision was saved. Reload the review.");
        if (input.decision === "approved") {
          const response = await tx.leadResponse.update({ where: { id: review.responseId }, data: { classification: input.classification ?? review.response.classification } });
          await persistResponseOutcome(tx, response, true);
        }
      });
      return database().followUpReview.findUniqueOrThrow({ where: { id: reviewId }, include: { response: true } });
    },
  };
}
