import { randomUUID } from "node:crypto";
import { Annotation } from "@langchain/langgraph";
import { isUuid } from "../../validators/crm.validation.ts";
import { REPLY_CLASSES, type ReplyClassification } from "./reply-classification.ts";

export const WORKFLOW_STAGES = ["created", "icp", "icp_review", "research", "research_review", "find_leads", "qualify", "fit_review", "draft_ready", "outreach", "draft_review", "simulate", "awaiting_reply", "reply_review", "response", "crm_update", "followup_draft_review", "followup_simulate", "completed", "failed"] as const;
export const WORKFLOW_ERROR_CODES = ["provider_unavailable", "invalid_output", "budget_exceeded", "stale_input", "not_found", "internal_error"] as const;
export const WORKFLOW_LIMITS = Object.freeze({ steps: 30, leads: 3, modelCalls: 16, toolCalls: 10 });
type Usage = { steps: number; modelCalls: number; toolCalls: number };
type Score = { leadId: string; score: number; category: "High Fit" | "Medium Fit" | "Low Fit"; uncertain: boolean };

// Checkpoints carry references, never provider payloads, prompts, credentials or contact details.
export const WorkflowState = Annotation.Root({
  version: Annotation<1>(),
  runId: Annotation<string>(),
  ownerId: Annotation<string>(),
  profileId: Annotation<string>(),
  icpId: Annotation<string | null>(),
  stage: Annotation<typeof WORKFLOW_STAGES[number]>(),
  resumeCount: Annotation<number>(),
  contactCompanyLimit: Annotation<number>(),
  leadIds: Annotation<string[]>(),
  qualificationIds: Annotation<string[]>(),
  reviewIds: Annotation<string[]>(),
  draftIds: Annotation<string[]>(),
  replyIds: Annotation<string[]>(),
  replyOutcomes: Annotation<{ leadId: string; responseId: string; classification: ReplyClassification }[]>(),
  scores: Annotation<Score[]>(),
  usage: Annotation<Usage>(),
  errorCode: Annotation<typeof WORKFLOW_ERROR_CODES[number] | null>(),
});
export type SalesWorkflowState = typeof WorkflowState.State;
export type SalesWorkflowUpdate = Partial<Omit<SalesWorkflowState, "version" | "runId" | "ownerId" | "profileId">>;
const keys = Object.keys(WorkflowState.spec);
const immutableKeys = ["version", "runId", "ownerId", "profileId"];
const referenceLists = ["leadIds", "qualificationIds", "reviewIds", "draftIds", "replyIds"] as const;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}
function invalid(): never { throw new Error("Invalid workflow state."); }
function uuid(value: unknown): value is string { return typeof value === "string" && isUuid(value); }

/** Shape checks do not authorize IDs: each node must use owner-scoped services. */
export function validateWorkflowState(value: unknown): SalesWorkflowState {
  // Older fit-only checkpoints predate reply outcomes; an absent list means no replies yet.
  if (record(value) && !Object.hasOwn(value, "replyOutcomes")) value = { ...value, replyOutcomes: [] };
  if (record(value) && !Object.hasOwn(value, "contactCompanyLimit")) value = { ...value, contactCompanyLimit: 1 };
  if (!record(value) || Object.keys(value).length !== keys.length || Object.keys(value).some(key => !keys.includes(key))) invalid();
  if (value.version !== 1 || !uuid(value.runId) || !uuid(value.ownerId) || !uuid(value.profileId)) invalid();
  if (value.icpId !== null && !uuid(value.icpId)) invalid();
  if (!WORKFLOW_STAGES.includes(value.stage as SalesWorkflowState["stage"])) invalid();
  if (typeof value.resumeCount !== "number" || !Number.isInteger(value.resumeCount) || value.resumeCount < 0 || value.resumeCount > WORKFLOW_LIMITS.steps) invalid();
  if (typeof value.contactCompanyLimit !== "number" || !Number.isInteger(value.contactCompanyLimit) || value.contactCompanyLimit < 1 || value.contactCompanyLimit > 5) invalid();
  if (value.errorCode !== null && !WORKFLOW_ERROR_CODES.includes(value.errorCode as NonNullable<SalesWorkflowState["errorCode"]>)) invalid();
  for (const key of referenceLists) {
    const list = value[key];
    if (!Array.isArray(list) || list.length > WORKFLOW_LIMITS.leads || list.some(id => !uuid(id)) || new Set(list).size !== list.length) invalid();
  }
  if (!Array.isArray(value.scores) || value.scores.length > WORKFLOW_LIMITS.leads) invalid();
  const leads = value.leadIds as string[];
  if (!Array.isArray(value.replyOutcomes) || value.replyOutcomes.length > WORKFLOW_LIMITS.leads) invalid();
  const outcomeLeads = new Set<string>();
  for (const outcome of value.replyOutcomes) {
    if (!record(outcome) || Object.keys(outcome).sort().join() !== "classification,leadId,responseId" || !uuid(outcome.leadId) || !leads.includes(outcome.leadId) || !uuid(outcome.responseId) || !(value.replyIds as string[]).includes(outcome.responseId) || outcomeLeads.has(outcome.leadId) || !REPLY_CLASSES.includes(outcome.classification as ReplyClassification)) invalid();
    outcomeLeads.add(outcome.leadId);
  }
  const seen = new Set<string>();
  for (const score of value.scores) {
    if (!record(score) || Object.keys(score).sort().join() !== "category,leadId,score,uncertain" || !uuid(score.leadId) || !leads.includes(score.leadId) || seen.has(score.leadId)) invalid();
    if (typeof score.score !== "number" || !Number.isFinite(score.score) || score.score < 0 || score.score > 100 || !["High Fit", "Medium Fit", "Low Fit"].includes(score.category as string) || typeof score.uncertain !== "boolean") invalid();
    seen.add(score.leadId);
  }
  if (!record(value.usage) || Object.keys(value.usage).sort().join() !== "modelCalls,steps,toolCalls") invalid();
  for (const key of ["steps", "modelCalls", "toolCalls"] as const) {
    const count = value.usage[key];
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > WORKFLOW_LIMITS[key]) invalid();
  }
  // Return an independent JSON snapshot so callers cannot mutate validated nested values.
  return structuredClone(value) as SalesWorkflowState;
}

/** Only trusted backend code creates identity; never pass request bodies here. */
export function initialWorkflowState(ownerId: string, profileId: string, runId: string = randomUUID(), contactCompanyLimit = 1): SalesWorkflowState {
  return validateWorkflowState({ version: 1, runId, ownerId, profileId, icpId: null, stage: "created", resumeCount: 0,
    contactCompanyLimit, leadIds: [], qualificationIds: [], reviewIds: [], draftIds: [], replyIds: [], replyOutcomes: [], scores: [],
    usage: { steps: 0, modelCalls: 0, toolCalls: 0 }, errorCode: null });
}

/** Wrap node results with this before returning them to LangGraph. */
export function applyWorkflowUpdate(current: SalesWorkflowState, update: unknown): SalesWorkflowState {
  const state = validateWorkflowState(current);
  if (!record(update) || Object.keys(update).some(key => !keys.includes(key) || immutableKeys.includes(key))) invalid();
  const next = validateWorkflowState({ ...state, ...update });
  if (next.contactCompanyLimit !== state.contactCompanyLimit) invalid();
  if (next.resumeCount < state.resumeCount) invalid();
  for (const key of ["steps", "modelCalls", "toolCalls"] as const) if (next.usage[key] < state.usage[key]) invalid();
  return next;
}

export function consumeWorkflowBudget(state: SalesWorkflowState, kind: keyof Usage): SalesWorkflowState {
  const current = validateWorkflowState(state);
  if (current.usage[kind] >= WORKFLOW_LIMITS[kind]) {
    return applyWorkflowUpdate(current, { stage: "failed", errorCode: "budget_exceeded" });
  }
  return applyWorkflowUpdate(current, { usage: { ...current.usage, [kind]: current.usage[kind] + 1 } });
}
