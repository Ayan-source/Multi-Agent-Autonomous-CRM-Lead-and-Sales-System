import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { responseInput, followUpDecisionInput } from "../validators/responses.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { OutreachConflictError } from "./outreach-drafts.service.ts";
import { classifyReply, suggestReply, canResolveReply } from "./ai/reply-classification.ts";
import type { TextModel } from "./ai/model.ts";
import { suppressionHash, isSuppressed } from "./suppression.service.ts";
import { persistResponseOutcome } from "./crm-update.service.ts";
import { WORKFLOW_LIMITS } from "./ai/workflow-state.ts";

export function createResponsesService(database: () => PrismaClient = getDatabase, model?: TextModel, prepareProductReply?: (ownerId: string, responseId: string) => Promise<unknown>) {
  const pendingSuggestions = new Set<string>();
  async function lead(ownerId: string, leadId: string) {
    const row = isUuid(leadId) ? await database().lead.findFirst({ where: { id: leadId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Lead not found."); return row;
  }
  return {
    async list(ownerId: string, leadId: string, take: number, skip: number) {
      const owned = await lead(ownerId, leadId);
      const rows = await database().leadResponse.findMany({ where: { ownerId, leadId }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: { followUpReview: true, followUpDrafts: { where: { ownerId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true, status: true } } } });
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
      // Reserve the reply/review first: retries cannot repeat a model request. A
      // clear validated model intent may resolve this review, never a draft approval.
      if (response.classification === "review_needed" && !await isSuppressed(database(), ownerId, owned.email) && !pendingSuggestions.has(ownerId) && pendingSuggestions.size < 2) {
        pendingSuggestions.add(ownerId);
        try {
          let permitted = Boolean(model);
          if (permitted && response.sourceRunId) {
            permitted = await database().$transaction(async tx => {
              const run = await tx.workflowRun.findFirst({ where: { id: response.sourceRunId!, ownerId } });
              if (!run) return false;
              await tx.workflowRun.update({ where: { id: run.id }, data: { updatedAt: run.updatedAt } });
              const attempts = await tx.workflowEvent.count({ where: { runId: run.id, kind: "model", eventKey: { endsWith: ":started" } } });
              const draftCalls = (await tx.outreachDraft.aggregate({ where: { sourceRunId: run.id, ownerId }, _sum: { modelCalls: true } }))._sum.modelCalls ?? 0;
              if (attempts + draftCalls >= WORKFLOW_LIMITS.modelCalls) return false;
              await tx.workflowEvent.create({ data: { runId: run.id, eventKey: `reply-model:${response.id}:started`, kind: "model", details: { responseId: response.id, purpose: "reply_classification", status: "started" } } });
              return true;
            });
          }
          const suggestion = permitted ? await suggestReply(input.text, model) : null;
          if (suggestion) await database().$transaction(async tx => {
            const currentLead = await tx.lead.findFirstOrThrow({ where: { id: leadId, ownerId } });
            await tx.lead.update({ where: { id: leadId }, data: { updatedAt: currentLead.updatedAt } });
            const latest = await tx.leadResponse.findFirst({ where: { ownerId, leadId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } });
            const automatic = latest?.id === response.id && suppressionHash(currentLead.email) === response.emailHash && canResolveReply(input.text, suggestion);
            const changed = await tx.leadResponse.updateMany({ where: { id: response.id, ownerId, classification: "review_needed", followUpReview: { status: "pending" } },
              data: { suggestedClassification: suggestion.classification, evidence: suggestion.evidence, modelVersion: suggestion.modelVersion, ...(automatic ? { classification: suggestion.classification } : {}) } });
            if (automatic && changed.count) {
              await tx.followUpReview.update({ where: { responseId: response.id }, data: { status: "approved", reason: "Automatically resolved clear reply intent from validated model evidence; not human review or outreach approval.", decidedAt: new Date() } });
              await persistResponseOutcome(tx, await tx.leadResponse.findUniqueOrThrow({ where: { id: response.id } }), false, true);
            }
          });
        } finally { pendingSuggestions.delete(ownerId); }
      }
      const saved = await database().leadResponse.findUniqueOrThrow({ where: { id: response.id } });
      if (saved.classification === "product_question" && !saved.sourceRunId && prepareProductReply) {
        try { await prepareProductReply(ownerId, saved.id); }
        catch { return { ...saved, followUpPreparationError: "Reply saved, but the follow-up draft could not be prepared. Check the current fit, product sources and model configuration." }; }
      }
      return saved;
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
      const result = await database().followUpReview.findUniqueOrThrow({ where: { id: reviewId }, include: { response: true } });
      if (result.status === "approved" && result.response.classification === "product_question" && !result.response.sourceRunId && prepareProductReply) {
        try { await prepareProductReply(ownerId, result.responseId); } catch { /* The saved intent decision remains visible; preparation can be explicitly retried. */ }
      }
      return result;
    },
  };
}
