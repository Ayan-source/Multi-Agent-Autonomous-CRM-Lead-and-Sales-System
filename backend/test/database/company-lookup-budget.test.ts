import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { createAgentTools } from "../../src/services/ai/agent-tools.ts";
import { initialWorkflowState, applyWorkflowUpdate } from "../../src/services/ai/workflow-state.ts";
import { createAgentToolServices } from "../../src/services/agent-tool-services.service.ts";
import { createWorkflowHistory } from "../../src/services/workflow-history.service.ts";
import { createContactSearchService } from "../../src/services/contact-search.service.ts";
import { SearchBudgetError } from "../../src/services/discovery-budget.service.ts";

test("durable company-lookup cap blocks additional domain requests after service recreation", async () => {
  const database = await openTestDatabase();
  const email = `domain-budget-${randomUUID()}@example.test`;
  try {
    const owner = await database.user.create({ data: { email, passwordHash: "unusable" } });
    const profile = await database.businessProfile.create({ data: { ownerId: owner.id, description: "Inventory software", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" } });
    const icp = await database.icp.create({ data: { profileId: profile.id, content: { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Supplied targets", unknowns: ["Intent unknown"] }, promptVersion: "test", modelVersion: "test" } });
    await database.businessProfile.update({ where: { id: profile.id }, data: { selectedIcpId: icp.id } });
    let state = applyWorkflowUpdate(initialWorkflowState(owner.id, profile.id, randomUUID(), 2), { icpId: icp.id, stage: "research" });
    const leaseToken = randomUUID();
    await database.workflowRun.create({ data: { id: state.runId, ownerId: owner.id, profileId: profile.id, state, autonomous: true, allowExternalResearch: true, status: "running", leaseToken, leaseUntil: new Date(Date.now() + 120000) } });
    const prospects = await Promise.all([1, 2, 3].map(index => database.prospect.create({ data: { ownerId: owner.id, domain: `budget-${index}-${randomUUID()}.example.test`, provider: "hunter", sourceEvidence: { endpoint: "discover" }, retrievedAt: new Date() } })));
    let calls = 0;
    const contacts = createContactSearchService(() => database, () => ({ findBusinessContacts: async (domain, limit) => {
      calls++; assert.equal(limit, 10);
      return { domain, contacts: [], rejectedCount: 0, retrievedAt: new Date("2071-01-01").toISOString() };
    } }), { now: () => new Date("2071-01-01"), limits: { monthly: 100, daily: 100, userDaily: 100 } });
    const history = createWorkflowHistory(() => database, state.runId, owner.id, leaseToken);
    for (const prospect of prospects.slice(0, 2)) {
      const tools = createAgentTools(state, createAgentToolServices(state, () => database, { contacts, automaticSaving: true }), event => history.audit(event), true);
      await tools.tools.find(tool => tool.name === "findBusinessContacts")!.invoke({ prospectId: prospect.id });
      state = tools.state();
      await database.workflowRun.update({ where: { id: state.runId }, data: { state } });
    }
    assert.equal(calls, 2);
    // Recreating services cannot reset the database-backed domain reservations.
    const tools = createAgentTools(state, createAgentToolServices(state, () => database, { contacts, automaticSaving: true }), event => history.audit(event), true);
    await assert.rejects(tools.tools.find(tool => tool.name === "findBusinessContacts")!.invoke({ prospectId: prospects[2].id }), error => error instanceof Error && error.cause instanceof SearchBudgetError);
    assert.equal(calls, 2);
  } finally {
    try { await database.user.deleteMany({ where: { email } }); }
    finally { await database.$disconnect(); }
  }
});
