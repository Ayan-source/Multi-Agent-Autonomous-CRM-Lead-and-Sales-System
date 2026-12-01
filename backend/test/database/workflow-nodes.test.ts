import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { createWorkflowNodes, createWorkflowNodeServices } from "../../src/services/workflow-nodes.service.ts";
import { initialWorkflowState, applyWorkflowUpdate } from "../../src/services/ai/workflow-state.ts";
import { createReviewsService } from "../../src/services/reviews.service.ts";
import { createAgentToolServices } from "../../src/services/agent-tool-services.service.ts";

test("workflow node adapters enforce ownership, current ICP selection, qualification retries and human decisions", async () => {
  const database = await openTestDatabase(); const suffix = randomUUID();
  const emails = [`workflow-${suffix}@example.test`, `workflow-other-${suffix}@example.test`];
  const domain = `workflow-${suffix}.example.test`;
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable" } });
    const profile = await database.businessProfile.create({ data: { ownerId: owner.id, description: "Synthetic inventory product", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" } });
    const content = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic test", unknowns: ["Intent unknown"] };
    const icp = await database.icp.create({ data: { profileId: profile.id, content, promptVersion: "test", modelVersion: "test" } });
    const services = createWorkflowNodeServices(() => database); const nodes = createWorkflowNodes(services);
    const initial = initialWorkflowState(owner.id, profile.id);
    assert.equal((await nodes.icp(initial)).stage, "icp_review");
    await database.businessProfile.update({ where: { id: profile.id }, data: { selectedIcpId: icp.id } });
    const prepared = applyWorkflowUpdate(initial, await nodes.icp(initial));
    assert.equal(prepared.icpId, icp.id);
    assert.equal((await nodes.icp(initialWorkflowState(other.id, profile.id))).errorCode, "not_found");
    await assert.rejects(services.selectedIcp(owner.id, profile.id, randomUUID()));
    const lead = await database.lead.create({ data: { ownerId: owner.id, email: `unknown@${domain}`, provider: "synthetic", jobTitle: "Owner" } });
    await database.lead.create({ data: { ownerId: other.id, email: `private@${domain}`, provider: "synthetic" } });
    const found = applyWorkflowUpdate(prepared, await nodes.find_leads(prepared));
    assert.deepEqual(found.leadIds, [lead.id]);
    const tools = createAgentToolServices(found, () => database);
    const firstActivity = await tools.saveCrmActivity({ leadId: lead.id });
    assert.deepEqual(await tools.saveCrmActivity({ leadId: lead.id }), firstActivity);
    assert.equal(await database.activity.count({ where: { leadId: lead.id } }), 1);
    const foreign = await database.lead.findFirstOrThrow({ where: { ownerId: other.id } });
    await assert.rejects(tools.saveCrmActivity({ leadId: foreign.id }));
    const qualified = applyWorkflowUpdate(found, await nodes.qualify(found));
    assert.equal(qualified.stage, "fit_review"); assert.equal(qualified.reviewIds.length, 1);
    assert.deepEqual((await nodes.qualify(found)).qualificationIds, qualified.qualificationIds);
    const reviews = createReviewsService(() => database);
    await reviews.decide(owner.id, qualified.reviewIds[0], "approved", "Synthetic review accepts the missing evidence for drafting only.");
    assert.equal((await nodes.qualify(found)).stage, "draft_ready");
    await database.lead.update({ where: { id: lead.id }, data: { industry: "Software", country: "France" } });
    assert.equal((await nodes.qualify(found)).stage, "completed");
    await database.businessProfile.update({ where: { id: profile.id }, data: { selectedIcpId: null } });
    assert.equal((await nodes.find_leads(found)).errorCode, "stale_input");
  } finally {
    await database.user.deleteMany({ where: { email: { in: emails } } });
    await database.$disconnect();
  }
});
