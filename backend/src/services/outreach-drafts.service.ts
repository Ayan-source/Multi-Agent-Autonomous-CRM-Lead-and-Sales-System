import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { Prisma, PrismaClient, OutreachDraft } from "../generated/prisma/client.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { isUuid, InputError } from "../validators/crm.validation.ts";
import { draftInput, manualReplyInput } from "../validators/outreach.validation.ts";
import { loadLeadEvaluation } from "./lead-evaluation.service.ts";
import { lockEvaluation, qualificationInclude, qualificationView } from "./qualifications.service.ts";
import { isSuppressed } from "./suppression.service.ts";
import { generateOutreach, OUTREACH_PROMPT_VERSION } from "./ai/outreach.ts";
import { ModelError, type TextModel } from "./ai/model.ts";
import { createKnowledgeRetrievalService, type KnowledgePassage } from "./knowledge-retrieval.service.ts";
import { boundedDraftRetrieval, generationInterrupted } from "../utils/draft-generation.ts";

export class OutreachConflictError extends Error {}
export function outreachKnowledgeQuestion(description:string,facts:{industry?:string|null;jobTitle?:string|null},replyText?:string){
  const clean=(text:string,limit:number)=>text.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim().slice(0,limit);
  const context=`Product context: ${clean(description,450)}.`;
  return (replyText
    ? `${context} Retrieve supported product facts or explicit limitations relevant to this saved reply: ${clean(replyText,350)}`
    : `${context} Retrieve product capabilities relevant to ${clean(facts.industry??"this business",100)} and ${clean(facts.jobTitle??"this contact",100)}.`).slice(0,1000);
}
export async function checkDraftReply(database:SearchDatabase,row:{responseId:string|null;ownerId:string;leadId:string;sourceRunId:string|null}) {
  if(!row.responseId)return;
  const reply=await database.leadResponse.findFirst({where:{id:row.responseId,ownerId:row.ownerId,leadId:row.leadId,...(row.sourceRunId?{sourceRunId:row.sourceRunId}:{}),classification:{in:["interested","follow_up_required","product_question"]}},include:{followUpReview:true}});
  if(!reply||reply.followUpReview?.status==="pending")throw new OutreachConflictError("The saved reply no longer permits this follow-up draft.");
  const latest=await database.leadResponse.findFirst({where:{ownerId:row.ownerId,leadId:row.leadId},orderBy:[{createdAt:"desc"},{id:"desc"}],select:{id:true}});
  if(latest?.id!==reply.id)throw new OutreachConflictError("A newer reply needs review before this follow-up can be used.");
}
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export async function knowledgeFingerprint(database: SearchDatabase, ownerId: string, profileId: string) {
  const documents = await database.knowledgeDocument.findMany({ where: { ownerId, profileId }, select: { id: true, sourceName: true, contentHash: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 501 });
  if (documents.length > 500) throw new OutreachConflictError("Too many product source versions for this profile. Archive unused sources before drafting.");
  const current = new Map<string, { id: string; sourceName: string; contentHash: string }>();
  for (const document of documents) if (!current.has(document.sourceName)) current.set(document.sourceName, document);
  return createHash("sha256").update(JSON.stringify([...current.values()].sort((a, b) => a.sourceName.localeCompare(b.sourceName)))).digest("hex");
}
export async function readyQualification(database: SearchDatabase, ownerId: string, qualificationId: string, leadId?: string) {
  const row = isUuid(qualificationId) ? await database.qualification.findFirst({ where: { id: qualificationId, ownerId, ...(leadId ? { leadId } : {}) }, include: qualificationInclude }) : null;
  if (!row) throw new CompanySearchNotFoundError("Qualification not found.");
  const view = await qualificationView(database, ownerId, row);
  if (view.gate.status !== "ready" || (row.category !== "High Fit" && row.reviewItem?.status !== "approved")) throw new OutreachConflictError("Qualify this lead and resolve its fit review before drafting.");
  const evaluation = await loadLeadEvaluation(database, ownerId, row.leadId, row.icpId);
  if (evaluation.icpRow.profile.selectedIcpId !== row.icpId) throw new OutreachConflictError("Use the business profile's currently selected ICP.");
  if (await isSuppressed(database, ownerId, evaluation.lead.email)) throw new OutreachConflictError("This contact opted out. Outreach is blocked.");
  return { row, evaluation };
}
type Retrieval = { retrieveKnowledge(ownerId: string, input: unknown): Promise<{ status: string; passages: KnowledgePassage[]; model?: { model: string; dimensions: number } }> };
export function createOutreachDraftsService(database: () => PrismaClient = getDatabase, model?: TextModel, knowledge: Retrieval = createKnowledgeRetrievalService(database), prepareKnowledge?: (ownerId: string, profileId: string) => Promise<unknown>) {
  async function owned(ownerId: string, draftId: string) {
    const row = isUuid(draftId) ? await database().outreachDraft.findFirst({ where: { id: draftId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Outreach draft not found.");
    return row;
  }
  async function view(row: OutreachDraft) {
    let stale = true; let suppressed = false;
    try {
      const { evaluation } = await readyQualification(database(), row.ownerId, row.qualificationId, row.leadId);
      await checkDraftReply(database(),row);
      stale = evaluation.fingerprint !== row.qualificationFingerprint || await knowledgeFingerprint(database(), row.ownerId, evaluation.icpRow.profileId) !== row.sourceFingerprint;
    } catch (error) { if (!(error instanceof OutreachConflictError) && !(error instanceof CompanySearchNotFoundError) && !(error instanceof InputError)) throw error; }
    const lead = await database().lead.findFirst({ where: { id: row.leadId, ownerId: row.ownerId }, select: { email: true } });
    if (lead) suppressed = await isSuppressed(database(), row.ownerId, lead.email);
    const interrupted = generationInterrupted(row);
    return { ...row, generationInterrupted: interrupted, canWriteManualReply: Boolean(row.responseId && !stale && !suppressed && ["held", "failed"].includes(row.status)), canRetryFollowUp: Boolean(row.responseId && !row.sourceRunId && !stale && !suppressed && (interrupted || ["held", "failed"].includes(row.status))), stale, suppressed, canApprove: !stale && !suppressed && row.status === "pending_review", canSimulate: !stale && !suppressed && row.status === "approved" };
  }
  return {
    async reviewQueue(ownerId: string, take: number, skip: number) {
      const rows = await database().outreachDraft.findMany({ where: { ownerId, status: { in: ["pending_review", "held", "failed"] } }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: { lead: { select: { id: true, email: true, contactName: true } } } });
      return { drafts: await Promise.all(rows.slice(0, take).map(async row => ({ ...await view(row), lead: row.lead }))), nextOffset: rows.length > take ? skip + take : null };
    },
    async detail(ownerId: string, draftId: string) { return view(await owned(ownerId, draftId)); },
    async list(ownerId: string, leadId: string, take: number, skip: number) {
      if (!isUuid(leadId) || !await database().lead.findFirst({ where: { id: leadId, ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Lead not found.");
      const rows = await database().outreachDraft.findMany({ where: { ownerId, leadId }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      return { drafts: await Promise.all(rows.slice(0, take).map(view)), nextOffset: rows.length > take ? skip + take : null };
    },
    async generate(ownerId: string, leadId: string, value: unknown, sourceRunId?: string) {
      const input = draftInput(value);
      const existing = await database().outreachDraft.findUnique({ where: { ownerId_requestId: { ownerId, requestId: input.requestId } } });
      if (existing) {
        if (existing.leadId !== leadId || existing.qualificationId !== input.qualificationId || existing.sourceRunId !== (sourceRunId ?? null) || existing.responseId !== (input.responseId??null)) throw new OutreachConflictError("Use a new request ID for a different draft.");
        return view(existing);
      }
      if (sourceRunId && !await database().workflowRun.findFirst({ where: { id: sourceRunId, ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Workflow not found.");
      const { row: qualification, evaluation } = await readyQualification(database(), ownerId, input.qualificationId, leadId);
      const reply=input.responseId?await database().leadResponse.findFirst({where:{id:input.responseId,ownerId,leadId,...(sourceRunId?{sourceRunId}:{}),classification:{in:["interested","follow_up_required","product_question"]}},include:{followUpReview:true}}):null;
      if(input.responseId&&(!reply||reply.followUpReview?.status==="pending"))throw new OutreachConflictError("Resolve this reply before preparing a follow-up.");
      if(input.responseId)await checkDraftReply(database(),{responseId:input.responseId,ownerId,leadId,sourceRunId:sourceRunId??null});
      // Manual drafting needs the same owned business brief and local indexing as
      // automatic campaigns. Prepare before capturing the draft's source version.
      if (prepareKnowledge) await prepareKnowledge(ownerId, evaluation.icpRow.profileId);
      const sourceFingerprint = await knowledgeFingerprint(database(), ownerId, evaluation.icpRow.profileId);
      let draft: OutreachDraft;
      try {
        draft = await database().$transaction(async tx => {
          await tx.user.update({ where: { id: ownerId }, data: { updatedAt: new Date() } });
          if (await tx.outreachDraft.count({ where: { ownerId, status: "generating", createdAt: { gt: new Date(Date.now() - 60000) } } }) >= 2) throw new OutreachConflictError("Two drafts are being generated. Wait before trying again.");
          return tx.outreachDraft.create({ data: { ownerId, leadId, qualificationId: qualification.id, requestId: input.requestId, sourceRunId,responseId:input.responseId,
            sourceFingerprint, qualificationFingerprint: evaluation.fingerprint, grounding: { status: "pending" }, promptVersion: OUTREACH_PROMPT_VERSION, modelVersion: model?.version } });
        });
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
          const retry = await database().outreachDraft.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId: input.requestId } } });
          if (retry.leadId !== leadId || retry.qualificationId !== input.qualificationId || retry.responseId!==(input.responseId??null) || retry.sourceRunId!==(sourceRunId??null)) throw new OutreachConflictError("This draft request ID is already used.");
          return view(retry);
        }
        throw error;
      }
      let retrievalEvidence: Record<string, unknown> | undefined;
      try {
        const question = outreachKnowledgeQuestion(evaluation.icpRow.profile.description,evaluation.facts,reply?.text);
        const retrieved = await boundedDraftRetrieval(knowledge.retrieveKnowledge(ownerId, { profileId: evaluation.icpRow.profileId, question, limit: 3 }));
        retrievalEvidence = { profileId: evaluation.icpRow.profileId, icpId: evaluation.icpRow.id, description: evaluation.icpRow.profile.description,
          question, status: retrieved.status, embeddingModel: retrieved.model?.model ?? null, dimensions: retrieved.model?.dimensions ?? null,
          passages: retrieved.passages.map(passage => ({ ...passage })) };
        let generated: Awaited<ReturnType<typeof generateOutreach>>;
        if (!retrieved.passages.length) generated = { status: "held", subject: reply ? "Your reply is needed" : "Product sources needed", body: reply ? "No relevant product passages were retrieved for this question. Please write the reply yourself below, or prepare the missing product facts and explicitly retry. No answer has been sent." : "Add and prepare relevant product knowledge before generating this outreach draft.", tone: "professional", grounding: { status: "held", reason: "No relevant prepared source passages.", claims: [], requiresHumanReview: true, version: "extractive-v1" } };
        else {
          if (!model) throw new ModelError();
          await database().outreachDraft.update({ where: { id: draft.id }, data: { modelCalls: 1 } });
          generated = await generateOutreach({ contactName: evaluation.lead.contactName, jobTitle: evaluation.facts.jobTitle ?? null, companyName: evaluation.lead.company?.name ?? null, provider: evaluation.lead.provider,...(reply?{replyText:reply.text}:{}) }, retrieved.passages, model);
        }
        await database().$transaction(async tx => {
          await lockEvaluation(tx, evaluation);
          await checkDraftReply(tx,draft);
          const fresh = await readyQualification(tx, ownerId, qualification.id, leadId);
          if (fresh.evaluation.fingerprint !== evaluation.fingerprint || await knowledgeFingerprint(tx, ownerId, evaluation.icpRow.profileId) !== sourceFingerprint) throw new OutreachConflictError("Lead or product sources changed during generation.");
          await tx.outreachDraft.updateMany({ where: { id: draft.id, status: "generating" }, data: { ...generated, grounding: json({ ...generated.grounding,
            retrievalEvidence,
          }) } });
        });
      } catch (error) {
        await database().outreachDraft.updateMany({ where: { id: draft.id, status: "generating" }, data: { status: error instanceof InputError ? "held" : "failed", errorCode: error instanceof ModelError ? "model_unavailable" : error instanceof OutreachConflictError ? "inputs_changed_or_suppressed" : error instanceof InputError ? "invalid_model_output" : "generation_failed",
          subject: "Draft unavailable", body: "Check the saved lead, fit decision and product knowledge before generating a new draft.", grounding: json({ status: "held", claims: [], requiresHumanReview: true, ...(retrievalEvidence ? { retrievalEvidence } : {}) }) } });
      }
      return view(await owned(ownerId, draft.id));
    },
    async saveManualReply(ownerId: string, draftId: string, value: unknown) {
      const input = manualReplyInput(value);
      const row = await owned(ownerId, draftId);
      const prior = row.grounding as Record<string, unknown>;
      if (row.responseId && prior.status === "human_authored" && prior.authorId === ownerId && prior.editReason === input.reason && row.body === input.body) return view(row);
      if (!row.responseId || !["held", "failed"].includes(row.status)) throw new OutreachConflictError("Write a human reply only for a held or failed response draft.");
      await database().$transaction(async tx => {
        const { evaluation } = await readyQualification(tx, ownerId, row.qualificationId, row.leadId);
        await lockEvaluation(tx, evaluation);
        await checkDraftReply(tx, row);
        const latest = await tx.outreachDraft.findFirst({ where: { ownerId, responseId: row.responseId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } });
        if (latest?.id !== row.id || evaluation.fingerprint !== row.qualificationFingerprint || await knowledgeFingerprint(tx, ownerId, evaluation.icpRow.profileId) !== row.sourceFingerprint) throw new OutreachConflictError("The reply draft or its inputs changed. Reload the latest draft before writing a reply.");
        const changed = await tx.outreachDraft.updateMany({ where: { id: row.id, ownerId, status: row.status, updatedAt: row.updatedAt }, data: {
          status: "pending_review", subject: "Following up on your reply", body: input.body, errorCode: null,
          grounding: json({ status: "human_authored", reason: "Written by the workspace owner; not an AI-grounded or source-verified answer.", authorId: ownerId, authoredAt: new Date().toISOString(), editReason: input.reason, claims: [], requiresHumanReview: true, previousGrounding: prior, ...(prior.retrievalEvidence ? { retrievalEvidence: prior.retrievalEvidence } : {}) }),
        } });
        if (!changed.count) throw new OutreachConflictError("Another reply was saved. Reload before continuing.");
      });
      return view(await owned(ownerId, draftId));
    },
    async review(ownerId: string, draftId: string, decision: "approved" | "rejected", reason: string) {
      const row = await owned(ownerId, draftId);
      if (["approved", "rejected"].includes(row.status)) {
        if (row.status !== decision || row.reviewReason !== reason) throw new OutreachConflictError("This draft already has a different saved decision.");
        return view(row);
      }
      await database().$transaction(async tx => {
        if (decision === "approved") {
          const grounding = row.grounding as { status?: string; authorId?: string };
          const humanReply = Boolean(row.responseId && grounding.status === "human_authored" && grounding.authorId === ownerId);
          if (row.status !== "pending_review" || (grounding.status !== "supported" && !humanReply)) throw new OutreachConflictError("Only a supported AI draft or an explicitly human-written reply awaiting review can be approved.");
          const { evaluation } = await readyQualification(tx, ownerId, row.qualificationId, row.leadId);
          await lockEvaluation(tx, evaluation);
          await checkDraftReply(tx,row);
          if (evaluation.fingerprint !== row.qualificationFingerprint || await knowledgeFingerprint(tx, ownerId, evaluation.icpRow.profileId) !== row.sourceFingerprint) throw new OutreachConflictError("This draft is stale. Generate a new draft before approval.");
        } else if (!["pending_review", "held", "failed"].includes(row.status)) throw new OutreachConflictError("Wait for generation before deciding this draft.");
        const changed = await tx.outreachDraft.updateMany({ where: { id: row.id, ownerId, status: row.status }, data: { status: decision, reviewReason: reason, reviewedAt: new Date() } });
        if (!changed.count) {
          const current = await tx.outreachDraft.findUniqueOrThrow({ where: { id: row.id } });
          if (current.status !== decision || current.reviewReason !== reason) throw new OutreachConflictError("Another review was saved. Reload this draft.");
        }
      });
      return view(await owned(ownerId, draftId));
    },
  };
}
