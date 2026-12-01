import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { createCandidatesService } from "./candidates.service.ts";
import { createQualificationsService } from "./qualifications.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { InputError } from "../validators/crm.validation.ts";
import { parseIcp } from "./ai/icp.ts";
import { categoryForScore } from "./scoring.service.ts";
import { applyWorkflowUpdate, consumeWorkflowBudget, validateWorkflowState, WORKFLOW_LIMITS, type SalesWorkflowState, type SalesWorkflowUpdate } from "./ai/workflow-state.ts";

export interface WorkflowQualification {
  id: string; leadId: string; score: number; category: ReturnType<typeof categoryForScore>; uncertain: boolean;
  matchStatus: string; stale: boolean;
  gate: { status: string };
  reviewItem: { id: string; status: string } | null;
}
export interface WorkflowNodeServices {
  selectedIcp(ownerId: string, profileId: string, requestedIcpId: string | null): Promise<string | null>;
  findLeads(ownerId: string, icpId: string, limit: number): Promise<string[]>;
  qualify(ownerId: string, leadId: string, icpId: string): Promise<WorkflowQualification>;
}

/** Production adapters always perform ownership checks again on each invocation. */
export function createWorkflowNodeServices(database: () => PrismaClient = getDatabase): WorkflowNodeServices {
  const candidates = createCandidatesService(database);
  const qualifications = createQualificationsService(database);
  return {
    async selectedIcp(ownerId, profileId, requestedIcpId) {
      const profile = await database().businessProfile.findFirst({ where: { id: profileId, ownerId } });
      if (!profile) throw new CompanySearchNotFoundError("Business profile not found.");
      if (requestedIcpId !== null && requestedIcpId !== profile.selectedIcpId) throw new InputError({ icpId: "Select this ICP on its business profile before running it." });
      if (!profile.selectedIcpId) return null;
      const icp = await database().icp.findFirst({ where: { id: profile.selectedIcpId, profileId, profile: { ownerId } } });
      if (!icp) throw new CompanySearchNotFoundError("Selected ICP not found.");
      parseIcp(JSON.stringify(icp.content), profile);
      return icp.id;
    },
    async findLeads(ownerId, icpId, limit) {
      return (await candidates.list(ownerId, icpId, limit, 0)).candidates.map(candidate => candidate.lead.id);
    },
    async qualify(ownerId, leadId, icpId) {
      const result = await qualifications.qualify(ownerId, leadId, icpId);
      const category = categoryForScore(result.score);
      if (result.category !== category) throw new Error("Stored qualification category is inconsistent.");
      return { ...result, category };
    },
  };
}

// Return mutable channels only; identities are never returned by a node.
function update(state: SalesWorkflowState): SalesWorkflowUpdate {
  const { version: _version, ownerId: _owner, profileId: _profile, runId: _run, ...result } = state;
  return result;
}
function failure(state: SalesWorkflowState, error: unknown): SalesWorkflowState {
  const errorCode = error instanceof CompanySearchNotFoundError ? "not_found" : error instanceof InputError ? "stale_input" : "internal_error";
  return applyWorkflowUpdate(state, { stage: "failed", errorCode });
}
async function checkedNode(input: SalesWorkflowState, execute: (state: SalesWorkflowState) => Promise<SalesWorkflowState>): Promise<SalesWorkflowUpdate> {
  let state = consumeWorkflowBudget(validateWorkflowState(input), "steps");
  if (state.stage === "failed") return update(state);
  try { state = await execute(state); } catch (error) { state = failure(state, error); }
  return update(validateWorkflowState(state));
}

export function qualificationRoute(rows: WorkflowQualification[]): "fit_review" | "draft_ready" | "completed" {
  const allowed = rows.filter(row => !row.stale && row.matchStatus !== "excluded" && row.reviewItem?.status !== "rejected" && row.gate.status !== "blocked");
  if (allowed.some(row => row.gate.status === "pending_review" || ((row.uncertain || row.matchStatus === "uncertain") && row.reviewItem?.status !== "approved"))) return "fit_review";
  if (allowed.some(row => row.gate.status === "ready" && (row.reviewItem?.status === "approved" || (!row.uncertain && row.category === "High Fit")))) return "draft_ready";
  return "completed";
}

export function createWorkflowNodes(services: WorkflowNodeServices = createWorkflowNodeServices()) {
  return {
    icp: (input: SalesWorkflowState) => checkedNode(input, async state => {
      const icpId = await services.selectedIcp(state.ownerId, state.profileId, state.icpId);
      // The existing ICP screen handles generation and explicit selection. Never silently select a proposal.
      return applyWorkflowUpdate(state, { icpId, stage: icpId ? "find_leads" : "icp_review" });
    }),
    find_leads: (input: SalesWorkflowState) => checkedNode(input, async state => {
      if (!state.icpId) return applyWorkflowUpdate(state, { stage: "icp_review" });
      const selected = await services.selectedIcp(state.ownerId, state.profileId, state.icpId);
      if (!selected) throw new InputError({ icpId: "Select a current ICP." });
      const leadIds = await services.findLeads(state.ownerId, selected, WORKFLOW_LIMITS.leads);
      return applyWorkflowUpdate(state, { leadIds, scores: [], qualificationIds: [], reviewIds: [], stage: leadIds.length ? "qualify" : "completed" });
    }),
    qualify: (input: SalesWorkflowState) => checkedNode(input, async state => {
      if (!state.icpId) return applyWorkflowUpdate(state, { stage: "icp_review" });
      if (!await services.selectedIcp(state.ownerId, state.profileId, state.icpId)) throw new InputError({ icpId: "Select a current ICP." });
      const rows: WorkflowQualification[] = [];
      for (const leadId of state.leadIds) {
        const row = await services.qualify(state.ownerId, leadId, state.icpId);
        if (row.leadId !== leadId || row.category !== categoryForScore(row.score)) throw new Error("Invalid qualification result.");
        rows.push(row);
      }
      return applyWorkflowUpdate(state, { stage: qualificationRoute(rows), qualificationIds: rows.map(row => row.id),
        reviewIds: rows.flatMap(row => row.reviewItem ? [row.reviewItem.id] : []),
        scores: rows.map(row => ({ leadId: row.leadId, score: row.score, category: row.category, uncertain: row.uncertain })),
      });
    }),
  };
}
