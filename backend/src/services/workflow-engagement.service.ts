import { createHash } from "node:crypto";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { readyQualification, createOutreachDraftsService, OutreachConflictError } from "./outreach-drafts.service.ts";
import { createSimulatedContactService } from "./simulated-contact.service.ts";
import { createKnowledgeRetrievalService } from "./knowledge-retrieval.service.ts";
import type { KnowledgeEmbeddings } from "./ai/embeddings.ts";
import type { TextModel } from "./ai/model.ts";
import { applyWorkflowUpdate, consumeWorkflowBudget, validateWorkflowState, WORKFLOW_LIMITS, type SalesWorkflowState, type SalesWorkflowUpdate } from "./ai/workflow-state.ts";
import { REPLY_CLASSES, type ReplyClassification } from "./ai/reply-classification.ts";
import { persistResponseOutcome } from "./crm-update.service.ts";
import { suppressionHash, isSuppressed } from "./suppression.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { createCampaignKnowledgeService } from "./campaign-knowledge.service.ts";

type DraftRef = { id: string; leadId: string; status: string };
type ReplyRef = { id: string; leadId: string; classification: ReplyClassification; reviewPending: boolean };
export interface EngagementServices {
  eligible(ownerId: string, qualificationId: string): Promise<{ leadId: string } | null>;
  modelAttempts(ownerId: string, runId: string): Promise<number>;
  existingDraft(ownerId: string, runId: string, qualificationId: string): Promise<DraftRef | null>;
  draft(ownerId: string, leadId: string, qualificationId: string, runId: string): Promise<DraftRef>;
  drafts(ownerId: string, runId: string, ids: string[]): Promise<DraftRef[]>;
  simulate(ownerId: string, draftId: string): Promise<void>;
  contacted(ownerId: string, runId: string): Promise<string[]>;
  replies(ownerId: string, runId: string, leadIds: string[]): Promise<ReplyRef[]>;
  updateCrm(ownerId: string, runId: string, responseId: string): Promise<void>;
  prepareFollowUps?(state:SalesWorkflowState):Promise<{draftIds:string[];modelCalls:number;budgetExceeded:boolean}>;
}
export function workflowDraftRequestId(runId: string, qualificationId: string) {
  const bytes = createHash("sha256").update(JSON.stringify(["workflow-draft-v1", runId, qualificationId])).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = bytes.toString("hex"); return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function createEngagementServices(database: () => PrismaClient, model?: TextModel, embeddings?: () => KnowledgeEmbeddings, automaticKnowledge=false): EngagementServices {
  const drafts = createOutreachDraftsService(database, model, createKnowledgeRetrievalService(database, embeddings));
  const contacts = createSimulatedContactService(database);
  return {
    ...(automaticKnowledge?{async prepareFollowUps(state:SalesWorkflowState){
      const responses=await database().leadResponse.findMany({where:{id:{in:state.replyIds},ownerId:state.ownerId,sourceRunId:state.runId,classification:{in:["interested","follow_up_required","product_question"]}},include:{followUpReview:true}});
      const ids:string[]=[];
      const attempts=async()=>await database().workflowEvent.count({where:{runId:state.runId,kind:"model",eventKey:{endsWith:":started"}}})+((await database().outreachDraft.aggregate({where:{ownerId:state.ownerId,sourceRunId:state.runId},_sum:{modelCalls:true}}))._sum.modelCalls??0);
      for(const response of responses){
        if(response.followUpReview?.status==="pending")continue;
        const qualification=await database().qualification.findFirst({where:{id:{in:state.qualificationIds},ownerId:state.ownerId,leadId:response.leadId},select:{id:true}});
        if(!qualification||await isSuppressed(database(),state.ownerId,(await database().lead.findFirstOrThrow({where:{id:response.leadId,ownerId:state.ownerId},select:{email:true}})).email))continue;
        const requestId=workflowDraftRequestId(state.runId,`reply:${response.id}`);
        const existing=await database().outreachDraft.findUnique({where:{ownerId_requestId:{ownerId:state.ownerId,requestId}}});
        if(existing?.status==="generating")await database().outreachDraft.update({where:{id:existing.id},data:{status:"failed",errorCode:"interrupted_generation"}});
        if(!existing&&await attempts()>=WORKFLOW_LIMITS.modelCalls)return {draftIds:ids,modelCalls:await attempts(),budgetExceeded:true};
        const result=existing??await drafts.generate(state.ownerId,response.leadId,{qualificationId:qualification.id,requestId,responseId:response.id},state.runId);
        ids.push(result.id);
      }
      return {draftIds:ids,modelCalls:await attempts(),budgetExceeded:false};
    }}:{}),
    async eligible(ownerId, qualificationId) {
      try { return { leadId: (await readyQualification(database(), ownerId, qualificationId)).row.leadId }; }
      catch (error) { if (error instanceof OutreachConflictError || error instanceof CompanySearchNotFoundError) return null; throw error; }
    },
    async modelAttempts(ownerId, runId) {
      const [decisions, draftCalls] = await Promise.all([
        database().workflowEvent.count({ where: { runId, run: { ownerId }, kind: "model", eventKey: { endsWith: ":started" } } }),
        database().outreachDraft.aggregate({ where: { ownerId, sourceRunId: runId }, _sum: { modelCalls: true } }),
      ]);
      return decisions + (draftCalls._sum.modelCalls ?? 0);
    },
    async existingDraft(ownerId, runId, qualificationId) {
      const draft = await database().outreachDraft.findUnique({ where: { ownerId_requestId: { ownerId, requestId: workflowDraftRequestId(runId, qualificationId) } } });
      if (!draft || draft.sourceRunId !== runId || draft.qualificationId !== qualificationId) return null;
      if (draft.status === "generating") {
        await database().outreachDraft.updateMany({ where: { id: draft.id, ownerId, sourceRunId: runId, status: "generating" }, data: { status: "failed", errorCode: "interrupted_generation" } });
        return { ...draft, status: "failed" };
      }
      return draft;
    },
    async draft(ownerId, leadId, qualificationId, runId) {
      if(automaticKnowledge){
        const owned=await readyQualification(database(),ownerId,qualificationId,leadId);
        await createCampaignKnowledgeService(database,embeddings).prepare(ownerId,owned.evaluation.icpRow.profileId);
      }
      const result = await drafts.generate(ownerId, leadId, { qualificationId, requestId: workflowDraftRequestId(runId, qualificationId) }, runId);
      if (result.status === "generating") {
        // A recovered node found an interrupted generation reservation. Never spend model credit again.
        await database().outreachDraft.updateMany({ where: { id: result.id, ownerId, sourceRunId: runId, status: "generating" }, data: { status: "failed", errorCode: "interrupted_generation" } });
        return { ...result, status: "failed" };
      }
      return result;
    },
    drafts: (ownerId, runId, ids) => database().outreachDraft.findMany({ where: { id: { in: ids }, ownerId, sourceRunId: runId }, select: { id: true, leadId: true, status: true } }),
    async simulate(ownerId, draftId) { await contacts.simulate(ownerId, draftId); },
    async contacted(ownerId, runId) {
      const rows = await database().activity.findMany({ where: { type: "simulated_contact", lead: { ownerId }, details: { path: ["sourceRunId"], equals: runId } }, select: { leadId: true }, distinct: ["leadId"], take: 4 });
      return rows.map(row => row.leadId);
    },
    async replies(ownerId, runId, leadIds) {
      const rows = await database().leadResponse.findMany({ where: { ownerId, sourceRunId: runId, leadId: { in: leadIds } }, distinct: ["leadId"],
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 3, include: { followUpReview: true } });
      return rows.map(row => {
        if (!REPLY_CLASSES.includes(row.classification as ReplyClassification)) throw new Error("Unknown reply outcome.");
        return { id: row.id, leadId: row.leadId, classification: row.classification as ReplyClassification, reviewPending: row.followUpReview?.status === "pending" };
      });
    },
    async updateCrm(ownerId, runId, responseId) {
      await database().$transaction(async tx => {
        const response = await tx.leadResponse.findFirstOrThrow({ where: { id: responseId, ownerId, sourceRunId: runId } });
        const lead = await tx.lead.findFirstOrThrow({ where: { id: response.leadId, ownerId } });
        const locked = await tx.lead.updateMany({ where: { id: lead.id, ownerId, updatedAt: lead.updatedAt }, data: { updatedAt: lead.updatedAt } });
        if (!locked.count || suppressionHash(lead.email) !== response.emailHash) throw new OutreachConflictError("Reply recipient changed before the CRM update.");
        await persistResponseOutcome(tx, response);
      });
    },
  };
}
function patch(state: SalesWorkflowState): SalesWorkflowUpdate {
  const { ownerId: _owner, profileId: _profile, runId: _run, version: _version, ...update } = state; return update;
}
export function createEngagementNodes(services: EngagementServices) {
  const checked = (execute: (state: SalesWorkflowState) => Promise<SalesWorkflowState>) => async (input: SalesWorkflowState) => {
    let state = consumeWorkflowBudget(input, "steps");
    if (state.stage === "failed") return patch(state);
    try { state = await execute(state); }
    catch { state = applyWorkflowUpdate(state, { stage: "failed", errorCode: "stale_input" }); }
    return patch(validateWorkflowState(state));
  };
  return {
    outreach: checked(async state => {
      const draftIds: string[] = [];
      for (const qualificationId of state.qualificationIds) {
        const ready = await services.eligible(state.ownerId, qualificationId);
        if (!ready || !state.leadIds.includes(ready.leadId)) continue;
        const existing = await services.existingDraft(state.ownerId, state.runId, qualificationId);
        const attempts = Math.max(state.usage.modelCalls, await services.modelAttempts(state.ownerId, state.runId));
        if (!existing && attempts >= WORKFLOW_LIMITS.modelCalls) return applyWorkflowUpdate(state, { draftIds, stage: "failed", errorCode: "budget_exceeded" });
        const draft = existing ?? await services.draft(state.ownerId, ready.leadId, qualificationId, state.runId);
        draftIds.push(draft.id);
        state = applyWorkflowUpdate(state, { usage: { ...state.usage, modelCalls: Math.max(state.usage.modelCalls, await services.modelAttempts(state.ownerId, state.runId)) } });
      }
      return applyWorkflowUpdate(state, { draftIds, stage: draftIds.length ? "draft_review" : "completed" });
    }),
    simulate: checked(async state => {
      const drafts = await services.drafts(state.ownerId, state.runId, state.draftIds);
      if (drafts.length !== state.draftIds.length) throw new Error("Missing run draft.");
      if (drafts.some(draft => !["approved", "rejected"].includes(draft.status))) return applyWorkflowUpdate(state, { stage: "draft_review" });
      for (const draft of drafts) if (draft.status === "approved") {
        try { await services.simulate(state.ownerId, draft.id); }
        catch (error) { if (!(error instanceof OutreachConflictError)) throw error; }
      }
      return applyWorkflowUpdate(state, { stage: (await services.contacted(state.ownerId, state.runId)).length ? "awaiting_reply" : "completed" });
    }),
    response: checked(async state => {
      const replies = await services.replies(state.ownerId, state.runId, state.leadIds);
      return applyWorkflowUpdate(state, { replyIds: replies.map(reply => reply.id), replyOutcomes: replies.map(reply => ({ leadId: reply.leadId, responseId: reply.id, classification: reply.classification })), stage: replies.length ? "crm_update" : "awaiting_reply" });
    }),
    crm_update: checked(async state => {
      for (const responseId of state.replyIds) await services.updateCrm(state.ownerId, state.runId, responseId);
      const replies = await services.replies(state.ownerId, state.runId, state.leadIds);
      const contacted = await services.contacted(state.ownerId, state.runId);
      let stage:SalesWorkflowState["stage"] = replies.some(reply => reply.reviewPending) ? "reply_review" : contacted.some(id => !replies.some(reply => reply.leadId === id)) ? "awaiting_reply" : "completed";
      if(stage==="completed"&&services.prepareFollowUps){
        const prepared=await services.prepareFollowUps(state);
        state=applyWorkflowUpdate(state,{draftIds:prepared.draftIds,usage:{...state.usage,modelCalls:Math.max(state.usage.modelCalls,prepared.modelCalls)}});
        if(prepared.budgetExceeded)return applyWorkflowUpdate(state,{stage:"failed",errorCode:"budget_exceeded"});
        if(prepared.draftIds.length)stage="followup_draft_review";
      }
      return applyWorkflowUpdate(state, { stage, replyIds: replies.map(reply => reply.id), replyOutcomes: replies.map(reply => ({ leadId: reply.leadId, responseId: reply.id, classification: reply.classification })) });
    }),
  };
}
