import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { StateGraph, START, END } from "@langchain/langgraph";
import { WorkflowState, initialWorkflowState, validateWorkflowState, applyWorkflowUpdate, consumeWorkflowBudget, WORKFLOW_LIMITS } from "../src/services/ai/workflow-state.ts";

const initial = () => initialWorkflowState(randomUUID(), randomUUID());
test("workflow identity and compact references survive a real LangGraph invocation", async () => {
  const state = initial(); const leadId = randomUUID();
  const graph = new StateGraph(WorkflowState).addNode("find", current => {
    const next = applyWorkflowUpdate(consumeWorkflowBudget(current, "steps"), { stage: "qualify", leadIds: [leadId] });
    return { stage: next.stage, leadIds: next.leadIds, usage: next.usage };
  }).addEdge(START, "find").addEdge("find", END).compile();
  const result = validateWorkflowState(await graph.invoke(state));
  assert.equal(result.ownerId, state.ownerId); assert.equal(result.runId, state.runId);
  assert.deepEqual(result.leadIds, [leadId]); assert.equal(result.usage.steps, 1);
});
test("workflow updates reject identity changes, raw errors and oversized or invalid references", () => {
  const state = initial();
  for (const update of [{ ownerId: randomUUID() }, { runId: state.runId }, { version: 1 }, { profileId: randomUUID() }, { apiKey: "secret" }, { errorCode: "raw provider response" }, { leadIds: Array.from({ length: 4 }, () => randomUUID()) }, { leadIds: ["bad-id"] }, { stage: "invented" }]) {
    assert.throws(() => applyWorkflowUpdate(state, update));
  }
  const id = randomUUID(); assert.throws(() => applyWorkflowUpdate(state, { leadIds: [id, id] }));
  assert.throws(() => validateWorkflowState({ ...state, ownerId: null }));
});
test("scores refer only to bounded candidate IDs and state copies cannot mutate prior checkpoints", () => {
  const state = initial(); const leadId = randomUUID();
  const score = { leadId, score: 80, category: "High Fit", uncertain: false };
  assert.throws(() => applyWorkflowUpdate(state, { scores: [score] }));
  for (const value of [NaN, Infinity, -1, 101]) assert.throws(() => applyWorkflowUpdate(state, { leadIds: [leadId], scores: [{ ...score, score: value }] }));
  const update = { leadIds: [leadId], scores: [score] };
  const next = applyWorkflowUpdate(state, update); update.leadIds.push(randomUUID()); score.score = 0;
  assert.equal(next.leadIds.length, 1); assert.equal(next.scores[0].score, 80); assert.equal(state.leadIds.length, 0);
});
test("budget exhaustion stops without increasing allowances or resetting consumption", () => {
  let state = initial();
  for (let index = 0; index < WORKFLOW_LIMITS.modelCalls; index++) state = consumeWorkflowBudget(state, "modelCalls");
  assert.equal(state.usage.modelCalls, WORKFLOW_LIMITS.modelCalls);
  state = consumeWorkflowBudget(state, "modelCalls");
  assert.equal(state.stage, "failed"); assert.equal(state.errorCode, "budget_exceeded");
  for (const usage of [{ ...state.usage, modelCalls: 0 }, { ...state.usage, steps: 0.5 }, { ...state.usage, toolCalls: 11 }, { ...state.usage, steps: NaN }, { ...state.usage, toolCalls: -1 }]) assert.throws(() => applyWorkflowUpdate(state, { usage }));
});
