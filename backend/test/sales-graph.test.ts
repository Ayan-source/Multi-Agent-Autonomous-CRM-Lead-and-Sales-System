import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MemorySaver, Command } from "@langchain/langgraph";
import { buildSalesGraph } from "../src/services/ai/sales-graph.ts";
import { initialWorkflowState, validateWorkflowState, type SalesWorkflowUpdate } from "../src/services/ai/workflow-state.ts";
import type { WorkflowNodeServices } from "../src/services/workflow-nodes.service.ts";

test("graph checkpoints uncertainty and rechecks a saved decision before reaching draft ready", async () => {
  const state = initialWorkflowState(randomUUID(), randomUUID()); const icpId = randomUUID(); const leadId = randomUUID(); const qualificationId = randomUUID(); const reviewId = randomUUID();
  let approved = false; let qualifications = 0;
  const services: WorkflowNodeServices = { selectedIcp: async () => icpId, findLeads: async () => [leadId], qualify: async () => {
    qualifications++; return { id: qualificationId, leadId, score: 20, category: "Low Fit", uncertain: true, stale: false, matchStatus: "uncertain",
      gate: { status: approved ? "ready" : "pending_review" }, reviewItem: { id: reviewId, status: approved ? "approved" : "pending" } };
  } };
  const checkpointer = new MemorySaver(); const config = { configurable: { thread_id: state.runId } };
  const graph = buildSalesGraph(services, checkpointer); await graph.invoke(state, config);
  const paused = await graph.getState(config); assert.equal(validateWorkflowState(paused.values).stage, "fit_review");
  assert.ok(paused.tasks.some(task => task.interrupts?.length)); assert.equal(qualifications, 1);
  approved = true;
  const rebuilt = buildSalesGraph(services, checkpointer);
  await rebuilt.invoke(new Command<unknown, SalesWorkflowUpdate, "review">({ resume: true, update: { resumeCount: 1 } }), config);
  const final = await rebuilt.getState(config); assert.equal(final.values.stage, "draft_ready");
  assert.equal(final.values.resumeCount, 1); assert.equal(final.next.length, 0); assert.equal(qualifications, 2);
});
test("missing ICP creates a human checkpoint without finding leads", async () => {
  const state = initialWorkflowState(randomUUID(), randomUUID()); let calls = 0;
  const graph = buildSalesGraph({ selectedIcp: async () => null, findLeads: async () => { calls++; return []; }, qualify: async () => { throw new Error("Unused"); } }, new MemorySaver());
  const config = { configurable: { thread_id: state.runId } }; await graph.invoke(state, config);
  const snapshot = await graph.getState(config); assert.equal(snapshot.values.stage, "icp_review"); assert.equal(calls, 0);
  assert.ok(snapshot.tasks.some(task => task.interrupts?.length));
});
