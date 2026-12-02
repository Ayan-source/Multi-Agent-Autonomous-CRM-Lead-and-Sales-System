import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MemorySaver, Command } from "@langchain/langgraph";
import { buildSalesGraph } from "../src/services/ai/sales-graph.ts";
import { initialWorkflowState, applyWorkflowUpdate, WORKFLOW_LIMITS, type SalesWorkflowUpdate } from "../src/services/ai/workflow-state.ts";
import { createEngagementNodes, type EngagementServices } from "../src/services/workflow-engagement.service.ts";
import { REPLY_CLASSES } from "../src/services/ai/reply-classification.ts";

function fixture() {
  const state = initialWorkflowState(randomUUID(), randomUUID()); const leadId = randomUUID(); const qualificationId = randomUUID(); const draftId = randomUUID(); const replyId = randomUUID();
  let approved = false; let replied = false; let simulated = 0; let generated = 0; let attempts = 0;
  const writes = new Set<string>();
  const services: EngagementServices = {
    eligible: async () => ({ leadId }), modelAttempts: async () => attempts, existingDraft: async () => null,
    draft: async () => { generated++; attempts++; return { id: draftId, leadId, status: "pending_review" }; },
    drafts: async () => [{ id: draftId, leadId, status: approved ? "approved" : "pending_review" }],
    simulate: async () => { simulated++; }, contacted: async () => simulated ? [leadId] : [],
    replies: async () => replied ? [{ id: replyId, leadId, classification: "interested", reviewPending: false }] : [],
    updateCrm: async (_owner, _run, id) => { writes.add(id); },
  };
  return { state, leadId, qualificationId, draftId, replyId, services, approve: () => { approved = true; }, reply: () => { replied = true; }, counts: () => ({ simulated, generated, writes: writes.size }) };
}
test("outreach graph cannot simulate a pending draft; approved contact pauses for a reply and updates CRM once", async () => {
  const f = fixture(); const graph = buildSalesGraph({ selectedIcp: async () => randomUUID(), findLeads: async () => [f.leadId], qualify: async () => ({ id: f.qualificationId, leadId: f.leadId, score: 100, category: "High Fit", uncertain: false, stale: false, matchStatus: "matched", gate: { status: "ready" }, reviewItem: null }) }, new MemorySaver(), undefined, f.services);
  const config = { configurable: { thread_id: f.state.runId }, recursionLimit: 80 };
  await graph.invoke(f.state, config); assert.equal((await graph.getState(config)).values.stage, "draft_review");
  const resume = (count: number) => graph.invoke(new Command<unknown, SalesWorkflowUpdate, "review">({ resume: true, update: { resumeCount: count } }), config);
  await resume(1); assert.equal(f.counts().simulated, 0); assert.equal((await graph.getState(config)).values.stage, "draft_review");
  f.approve(); await resume(2); assert.equal((await graph.getState(config)).values.stage, "awaiting_reply"); assert.equal(f.counts().simulated, 1);
  f.reply(); await resume(3); const final = await graph.getState(config);
  assert.equal(final.values.stage, "completed"); assert.equal(final.values.replyOutcomes[0].classification, "interested");
  await graph.invoke(null, config); assert.deepEqual(f.counts(), { simulated: 1, generated: 1, writes: 1 });
});
test("rejected or suppressed candidates finish without simulated contact and model budgets block new drafts", async () => {
  const f = fixture(); const state = applyWorkflowUpdate(f.state, { leadIds: [f.leadId], qualificationIds: [f.qualificationId], draftIds: [f.draftId] });
  f.services.drafts = async () => [{ id: f.draftId, leadId: f.leadId, status: "rejected" }];
  assert.equal((await createEngagementNodes(f.services).simulate(state)).stage, "completed"); assert.equal(f.counts().simulated, 0);
  f.services.eligible = async () => null; assert.equal((await createEngagementNodes(f.services).outreach(state)).stage, "completed");
  f.services.eligible = async () => ({ leadId: f.leadId }); f.services.modelAttempts = async () => WORKFLOW_LIMITS.modelCalls;
  assert.equal((await createEngagementNodes(f.services).outreach(state)).errorCode, "budget_exceeded"); assert.equal(f.counts().generated, 0);
});
test("response branches retain all supported intents and pause unresolved reviews", async () => {
  const f = fixture(); const state = applyWorkflowUpdate(f.state, { leadIds: [f.leadId] });
  f.services.contacted = async () => [f.leadId];
  for (const classification of REPLY_CLASSES) {
    f.services.replies = async () => [{ id: f.replyId, leadId: f.leadId, classification, reviewPending: classification === "review_needed" || classification === "follow_up_required" }];
    const nodes = createEngagementNodes(f.services); const response = applyWorkflowUpdate(state, await nodes.response(state));
    const crm = await nodes.crm_update(response);
    assert.equal(crm.replyOutcomes?.[0].classification, classification);
    assert.equal(crm.stage, classification === "review_needed" || classification === "follow_up_required" ? "reply_review" : "completed");
  }
});

test("automatic campaigns review a grounded follow-up before one final simulated contact", async () => {
  const f = fixture();
  const followUpId = randomUUID(); let followUpApproved = false; let preparations = 0;
  f.services.prepareFollowUps = async () => { preparations++; return { draftIds: [followUpId], modelCalls: 2, budgetExceeded: false }; };
  const originalDrafts = f.services.drafts;
  f.services.drafts = async (owner, run, ids) => ids.includes(followUpId)
    ? [{ id: followUpId, leadId: f.leadId, status: followUpApproved ? "approved" : "pending_review" }]
    : originalDrafts(owner, run, ids);
  const graph = buildSalesGraph({ selectedIcp: async () => randomUUID(), findLeads: async () => [f.leadId], qualify: async () => ({ id: f.qualificationId, leadId: f.leadId, score: 100, category: "High Fit", uncertain: false, stale: false, matchStatus: "matched", gate: { status: "ready" }, reviewItem: null }) }, new MemorySaver(), undefined, f.services);
  const config = { configurable: { thread_id: f.state.runId }, recursionLimit: 80 };
  const resume = (count: number) => graph.invoke(new Command<unknown, SalesWorkflowUpdate, "review">({ resume: true, update: { resumeCount: count } }), config);
  await graph.invoke(f.state, config); f.approve(); await resume(1);
  f.reply(); await resume(2);
  assert.equal((await graph.getState(config)).values.stage, "followup_draft_review");
  assert.equal(f.counts().simulated, 1);
  await resume(3);
  assert.equal((await graph.getState(config)).values.stage, "followup_draft_review");
  assert.equal(f.counts().simulated, 1);
  followUpApproved = true; await resume(4);
  assert.equal((await graph.getState(config)).values.stage, "completed");
  await graph.invoke(null, config);
  assert.equal(f.counts().simulated, 2); assert.equal(preparations, 1);
});
