import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { StateGraph, START, END } from "@langchain/langgraph";
import { initialWorkflowState, applyWorkflowUpdate, WorkflowState } from "../src/services/ai/workflow-state.ts";
import { createWorkflowNodes, qualificationRoute, type WorkflowQualification, type WorkflowNodeServices } from "../src/services/workflow-nodes.service.ts";
import { CompanySearchNotFoundError } from "../src/services/company-search.service.ts";

const row = (overrides: Partial<WorkflowQualification> = {}): WorkflowQualification => ({ id: randomUUID(), leadId: randomUUID(), score: 100, category: "High Fit", uncertain: false, stale: false, matchStatus: "matched", gate: { status: "ready" }, reviewItem: null, ...overrides });
test("ICP and finding nodes pass server identity and bounded candidate IDs through LangGraph", async () => {
  const state = initialWorkflowState(randomUUID(), randomUUID()); const icpId = randomUUID(); const leadId = randomUUID();
  const calls: unknown[] = [];
  const services: WorkflowNodeServices = {
    selectedIcp: async (...args) => { calls.push(args); return icpId; },
    findLeads: async (...args) => { calls.push(args); return [leadId]; },
    qualify: async () => { throw new Error("Not used"); },
  };
  const nodes = createWorkflowNodes(services);
  const graph = new StateGraph(WorkflowState).addNode("icp_node", nodes.icp).addNode("find_node", nodes.find_leads)
    .addEdge(START, "icp_node").addEdge("icp_node", "find_node").addEdge("find_node", END).compile();
  const result = await graph.invoke(state);
  assert.deepEqual(result.leadIds, [leadId]); assert.equal(result.icpId, icpId); assert.equal(result.stage, "qualify");
  assert.equal(result.usage.steps, 2); assert.deepEqual(calls[2], [state.ownerId, icpId, 3]);
});
test("missing ICP pauses before finding; missing ownership yields a safe failure without leaking errors", async () => {
  const state = initialWorkflowState(randomUUID(), randomUUID()); let found = 0;
  const services: WorkflowNodeServices = { selectedIcp: async () => null, findLeads: async () => { found++; return []; }, qualify: async () => row() };
  assert.equal((await createWorkflowNodes(services).icp(state)).stage, "icp_review");
  assert.equal((await createWorkflowNodes(services).find_leads(state)).stage, "icp_review"); assert.equal(found, 0);
  services.selectedIcp = async () => { throw new CompanySearchNotFoundError("secret raw response"); };
  const result = await createWorkflowNodes(services).icp(state);
  assert.equal(result.stage, "failed"); assert.equal(result.errorCode, "not_found"); assert.doesNotMatch(JSON.stringify(result), /secret/);
});
test("qualification routes block exclusions and stale decisions, pause uncertainty and allow fresh approvals", () => {
  assert.equal(qualificationRoute([row()]), "draft_ready");
  assert.equal(qualificationRoute([row({ score: 40, category: "Medium Fit" })]), "completed");
  assert.equal(qualificationRoute([row({ score: 0, category: "Low Fit" })]), "completed");
  assert.equal(qualificationRoute([row({ uncertain: true, gate: { status: "pending_review" } })]), "fit_review");
  const approved = { id: randomUUID(), status: "approved" };
  assert.equal(qualificationRoute([row({ uncertain: true, score: 20, category: "Low Fit", matchStatus: "uncertain", reviewItem: approved })]), "draft_ready");
  for (const overrides of [{ stale: true }, { matchStatus: "excluded" }, { reviewItem: { ...approved, status: "rejected" } }, { gate: { status: "blocked" } }]) assert.equal(qualificationRoute([row({ ...overrides, reviewItem: approved, ...overrides })]), "completed");
  assert.equal(qualificationRoute([row(), row({ uncertain: true })]), "fit_review");
  assert.equal(qualificationRoute([]), "completed");
});
test("qualification node stores references and rule scores only and stops before side effects on exhausted budget", async () => {
  let calls = 0; const result = row(); const icpId = randomUUID();
  const state = applyWorkflowUpdate(initialWorkflowState(randomUUID(), randomUUID()), { icpId, leadIds: [result.leadId] });
  const nodes = createWorkflowNodes({ selectedIcp: async () => icpId, findLeads: async () => [], qualify: async (owner, lead, icp) => {
    calls++; assert.equal(owner, state.ownerId); assert.equal(lead, result.leadId); assert.equal(icp, icpId); return result;
  } });
  const update = await nodes.qualify(state); assert.equal(update.stage, "draft_ready");
  assert.deepEqual(update.qualificationIds, [result.id]); assert.equal(update.scores?.[0].score, 100);
  const exhausted = applyWorkflowUpdate(state, { usage: { ...state.usage, steps: 30 } });
  assert.equal((await nodes.qualify(exhausted)).errorCode, "budget_exceeded"); assert.equal(calls, 1);
});
