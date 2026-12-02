import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { InputError, isUuid } from "../validators/crm.validation.ts";
import { workflowStartInput, workflowResumeInput } from "../validators/workflows.validation.ts";
import { initialWorkflowState, applyWorkflowUpdate, validateWorkflowState } from "./ai/workflow-state.ts";
import { createWorkflowNodeServices } from "./workflow-nodes.service.ts";

export class WorkflowConflictError extends Error {}
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export function createWorkflowsService(database: () => PrismaClient = getDatabase) {
  async function owned(ownerId: string, runId: string) {
    const row = isUuid(runId) ? await database().workflowRun.findFirst({ where: { id: runId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Workflow not found.");
    return row;
  }
  async function detail(ownerId: string, runId: string) {
    const row = await owned(ownerId, runId);
    const events = await database().workflowEvent.findMany({ where: { runId: row.id }, take: 101, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const state = validateWorkflowState(row.state);
    const replyReviews = state.replyIds.length ? await database().followUpReview.findMany({ where: { ownerId, responseId: { in: state.replyIds }, response: { sourceRunId: row.id } }, select: { id: true } }) : [];
    return { id: row.id, profileId: row.profileId, status: row.status, state: validateWorkflowState(row.state), allowExternalResearch: row.allowExternalResearch,
      prepareOutreach: row.prepareOutreach, autonomous: row.autonomous, targetLeadCount: row.targetLeadCount, includeHunterContact:row.includeHunterContact, replyReviewIds: replyReviews.map(review => review.id), resumeVersion: row.resumeVersion, errorCode: row.errorCode, createdAt: row.createdAt, updatedAt: row.updatedAt,
      events: events.slice(0, 100).reverse().map(({ id, kind, details, createdAt }) => ({ id, kind, details, createdAt })), olderEventsOmitted: events.length > 100 };
  }
  return {
    detail,
    async list(ownerId: string, take: number, skip: number, filter: "all" | "active" = "all") {
      const rows = await database().workflowRun.findMany({ where: { ownerId, ...(filter === "active" ? { status: { in: ["queued", "running"] } } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: take + 1, skip,
        select: { id: true, profileId: true, status: true, state: true, createdAt: true, updatedAt: true } });
      return { runs: rows.slice(0, take).map(row => ({ ...row, state: validateWorkflowState(row.state) })), nextOffset: rows.length > take ? skip + take : null };
    },
    async start(ownerId: string, value: unknown) {
      const input = workflowStartInput(value); const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      const existing = await database().workflowRun.findFirst({ where: { id: input.requestId, ownerId }, include: { events: { where: { eventKey: "created" } } } });
      if (existing) {
        const {contactCompanyLimit:_companyLimit,...beforeCompanyLimit}=input;
        const {includeHunterContact:_includeHunter,...previousInput}=beforeCompanyLimit;
        const {autonomous:_mode,targetLeadCount:_goal,...legacyInput}=previousInput;
        const legacyHash=createHash("sha256").update(JSON.stringify(legacyInput)).digest("hex");
        const savedHash=(existing.events[0]?.details as { requestHash?: string })?.requestHash;
        const compatibleLegacyRetry=!input.autonomous&&input.targetLeadCount===3&&!existing.autonomous&&existing.targetLeadCount===3&&savedHash===legacyHash;
        const compatiblePreviousRetry=!input.includeHunterContact&&!existing.includeHunterContact&&savedHash===createHash("sha256").update(JSON.stringify(previousInput)).digest("hex");
        const compatibleCompanyLimitRetry=input.contactCompanyLimit===1&&validateWorkflowState(existing.state).contactCompanyLimit===1&&savedHash===createHash("sha256").update(JSON.stringify(beforeCompanyLimit)).digest("hex");
        if(savedHash!==requestHash&&!compatibleCompanyLimitRetry&&!(input.contactCompanyLimit===1&&((compatibleLegacyRetry&&!input.includeHunterContact)||compatiblePreviousRetry)))throw new WorkflowConflictError("Use a new request ID for a different workflow.");
        return detail(ownerId, existing.id);
      }
      const services = createWorkflowNodeServices(database);
      const selected = await services.selectedIcp(ownerId, input.profileId, input.icpId);
      const state = applyWorkflowUpdate(initialWorkflowState(ownerId, input.profileId, input.requestId, input.contactCompanyLimit), { icpId: selected });
      // Serialize starts for one user, so concurrent tabs cannot bypass the two-active-run cap.
      try {
        await database().$transaction(async tx => {
          await tx.user.update({ where: { id: ownerId }, data: { updatedAt: new Date() } });
          if (await tx.workflowRun.count({ where: { ownerId, status: { in: ["queued", "running"] } } }) >= 2) throw new WorkflowConflictError("Two workflows are already active. Wait for one to pause or finish.");
          await tx.workflowRun.create({ data: { id: state.runId, ownerId, profileId: state.profileId, state: json(state), allowExternalResearch: input.allowExternalResearch, prepareOutreach: input.prepareOutreach,
            autonomous: input.autonomous, targetLeadCount: input.targetLeadCount,includeHunterContact:input.includeHunterContact,
            events: { create: { eventKey: "created", kind: "run", details: { requestHash, stage: "created" } } } } });
        });
      } catch (error) {
        if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
        const retry = await database().workflowEvent.findFirst({ where: { runId: input.requestId, run: { ownerId }, eventKey: "created" } });
        if ((retry?.details as { requestHash?: string })?.requestHash !== requestHash) throw new WorkflowConflictError("This request ID is already in use.");
      }
      return detail(ownerId, state.runId);
    },
    async resume(ownerId: string, runId: string, value: unknown) {
      const input = workflowResumeInput(value); const row = await owned(ownerId, runId);
      const state = validateWorkflowState(row.state);
      const key = `resume:${input.expectedVersion + 1}`;
      const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
      const previous = await database().workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: key } } });
      if (previous) {
        if ((previous.details as { requestHash?: string }).requestHash !== requestHash) throw new WorkflowConflictError("A different resume request is already saved.");
        return detail(ownerId, runId);
      }
      if (row.status !== "paused" || row.resumeVersion !== input.expectedVersion) throw new WorkflowConflictError("Reload this paused workflow before resuming.");
      if ((state.stage !== "fit_review" && input.reviewId) || (!["draft_review","followup_draft_review"].includes(state.stage) && input.draftId) || (state.stage !== "reply_review" && input.replyReviewId)) throw new InputError({ body: "This decision reference does not match the current pause." });
      if (state.stage === "fit_review") {
        if (!input.reviewId || !state.reviewIds.includes(input.reviewId)) throw new InputError({ reviewId: "Choose a saved decision belonging to this run." });
        const reviews = await database().reviewItem.findMany({ where: { id: { in: state.reviewIds }, ownerId } });
        if (reviews.length !== state.reviewIds.length || reviews.some(review => review.status === "pending")) throw new WorkflowConflictError("Save decisions for every fit review before resuming.");
      } else if (state.stage === "icp_review") {
        if (input.reviewId) throw new InputError({ reviewId: "This pause needs ICP selection, not a fit decision." });
        if (!await createWorkflowNodeServices(database).selectedIcp(ownerId, row.profileId, null)) throw new WorkflowConflictError("Generate and select an ICP before resuming.");
      } else if (state.stage === "research_review") {
        if (input.reviewId) throw new InputError({ reviewId: "Review saved research before resuming." });
      } else if (state.stage === "draft_review" || state.stage === "followup_draft_review") {
        if (!input.draftId || !state.draftIds.includes(input.draftId)) throw new InputError({ draftId: "Choose a saved draft decision from this run." });
        const drafts = await database().outreachDraft.findMany({ where: { id: { in: state.draftIds }, ownerId, sourceRunId: runId }, select: { status: true } });
        if (drafts.length !== state.draftIds.length || drafts.some(draft => !["approved", "rejected"].includes(draft.status))) throw new WorkflowConflictError("Approve or reject every run draft before resuming. Held drafts can only be rejected.");
      } else if (state.stage === "awaiting_reply") {
        if (!await database().leadResponse.count({ where: { ownerId, sourceRunId: runId, leadId: { in: state.leadIds }, id: { notIn: state.replyIds } } })) throw new WorkflowConflictError("Save a new simulated reply for this run before resuming.");
      } else if (state.stage === "reply_review") {
        const reviews = await database().followUpReview.findMany({ where: { ownerId, responseId: { in: state.replyIds }, response: { sourceRunId: runId } } });
        if (!input.replyReviewId || !reviews.some(review => review.id === input.replyReviewId)) throw new InputError({ replyReviewId: "Choose a saved reply review from this run." });
        if (reviews.some(review => review.status === "pending")) throw new WorkflowConflictError("Resolve all this run's pending reply reviews before resuming.");
      } else throw new WorkflowConflictError("This workflow has no resumable review checkpoint.");
      await database().$transaction(async tx => {
        const changed = await tx.workflowRun.updateMany({ where: { id: runId, ownerId, status: "paused", resumeVersion: input.expectedVersion }, data: { status: "queued", resumeVersion: { increment: 1 }, errorCode: null } });
        if (!changed.count) {
          const saved = await tx.workflowEvent.findUnique({ where: { runId_eventKey: { runId, eventKey: key } } });
          if ((saved?.details as { requestHash?: string })?.requestHash !== requestHash) throw new WorkflowConflictError("This workflow has already resumed. Reload it.");
          return;
        }
        await tx.workflowEvent.create({ data: { runId, eventKey: key, kind: "resume", details: json({ ...input, requestHash }) } });
      });
      return detail(ownerId, runId);
    },
  };
}
