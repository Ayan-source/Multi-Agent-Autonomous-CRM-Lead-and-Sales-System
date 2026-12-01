import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { loadTestDatabaseUrl } from "../../src/test-database-config.ts";
import { createWorkflowCheckpointer } from "../../src/services/workflow-checkpoints.service.ts";
import { createWorkflowExecutor } from "../../src/services/workflow-executor.service.ts";
import { createReviewsService } from "../../src/services/reviews.service.ts";
import { createWorkflowHistory } from "../../src/services/workflow-history.service.ts";
import { buildApp } from "../../src/app.ts";
import { AGENT_TOOL_NAMES } from "../../src/validators/agent-tools.validation.ts";
import type { AgentToolServices } from "../../src/services/ai/agent-tools.ts";

test("workflow HTTP isolation, durable pause/restart, saved-decision resume and duplicate retries", async () => {
  const database = await openTestDatabase(); const suffix = randomUUID();
  const emails = [`run-${suffix}@example.test`, `run-other-${suffix}@example.test`];
  const runId = randomUUID(); const auditRunId = randomUUID(); const researchRunId = randomUUID(); const failureRunId = randomUUID(); let actor = "";
  let checkpointer = createWorkflowCheckpointer(loadTestDatabaseUrl(process.env));
  const token = "c".repeat(64);
  const store = { createUser: async () => { throw new Error("Unused"); }, findUser: async () => null, createSession: async () => { throw new Error("Unused"); }, deleteSession: async () => false,
    findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null };
  const server = buildApp(store, () => database).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/workflows`;
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers: { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    await checkpointer.setup();
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable" } }); actor = owner.id;
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable" } });
    const profile = await database.businessProfile.create({ data: { ownerId: owner.id, description: "Synthetic workflow product", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" } });
    const content = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic facts", unknowns: ["Intent unknown"] };
    const icp = await database.icp.create({ data: { profileId: profile.id, content, promptVersion: "test", modelVersion: "test" } });
    await database.businessProfile.update({ where: { id: profile.id }, data: { selectedIcpId: icp.id } });
    await database.lead.create({ data: { ownerId: owner.id, email: `lead-${suffix}@example.test`, provider: "synthetic", jobTitle: "Owner" } });
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await request("", "POST", { requestId: runId, profileId: profile.id, ownerId: other.id })).status, 400);
    assert.equal((await request(`/${randomUUID()}`)).status, 404);
    const start = { requestId: runId, profileId: profile.id, icpId: icp.id };
    assert.equal((await request("", "POST", start)).status, 202);
    assert.equal((await request("", "POST", start)).status, 202);
    assert.equal(await database.workflowRun.count({ where: { ownerId: owner.id } }), 1);
    actor = other.id; assert.equal((await request(`/${runId}`)).status, 404);
    assert.equal((await (await request("")).json()).runs.length, 0); actor = owner.id;
    const executor = createWorkflowExecutor(() => database, checkpointer);
    const claimed = await Promise.all([executor.execute(runId), executor.execute(runId)]);
    assert.equal(claimed.filter(Boolean).length, 1);
    let detail = (await (await request(`/${runId}`)).json()).run;
    assert.equal(detail.status, "paused", JSON.stringify(detail)); assert.equal(detail.state.stage, "fit_review");
    const reviewId = detail.state.reviewIds[0]; assert.ok(reviewId);
    await checkpointer.end(); checkpointer = createWorkflowCheckpointer(loadTestDatabaseUrl(process.env));
    const restarted = createWorkflowExecutor(() => database, checkpointer);
    assert.equal(await restarted.execute(runId), false); // A restart cannot invent approval.
    await database.workflowRun.update({ where: { id: runId }, data: { status: "running", leaseToken: randomUUID(), leaseUntil: new Date(Date.now() - 1000) } });
    assert.equal(await restarted.execute(runId), true); // Recover a terminated worker's expired lease.
    assert.equal((await database.workflowRun.findUniqueOrThrow({ where: { id: runId } })).status, "paused");
    assert.equal((await request(`/${runId}/resume`, "POST", { expectedVersion: 0, reviewId })).status, 409);
    await createReviewsService(() => database).decide(owner.id, reviewId, "approved", "Synthetic reviewer accepts uncertainty for drafting.");
    assert.equal((await request(`/${runId}/resume`, "POST", { expectedVersion: 0, reviewId: randomUUID() })).status, 400);
    const resume = { expectedVersion: 0, reviewId };
    assert.equal((await request(`/${runId}/resume`, "POST", resume)).status, 202);
    assert.equal((await request(`/${runId}/resume`, "POST", resume)).status, 202);
    const child = await promisify(execFile)(process.execPath, [fileURLToPath(new URL("../helpers/workflow-restart.js", import.meta.url))], { env: { ...process.env, WORKFLOW_TEST_RUN_ID: runId }, timeout: 30000, maxBuffer: 64000 });
    assert.equal(JSON.parse(child.stdout).claimed, true);
    detail = (await (await request(`/${runId}`)).json()).run;
    assert.equal(detail.status, "completed", JSON.stringify(detail)); assert.equal(detail.state.stage, "draft_ready");
    assert.equal(detail.resumeVersion, 1); assert.equal(detail.state.resumeCount, 1);
    assert.equal(await restarted.execute(runId), false);
    assert.equal(await database.qualification.count({ where: { ownerId: owner.id } }), 1);
    assert.equal(detail.events.filter((event: { kind: string }) => event.kind === "resume").length, 1);
    // Persistent audit prevents repeated completed provider calls, or replay of incomplete calls.
    const leaseToken = randomUUID();
    await database.workflowRun.create({ data: { id: auditRunId, ownerId: owner.id, profileId: profile.id, state: detail.state, status: "running", leaseToken, leaseUntil: new Date(Date.now() + 60000) } });
    const history = createWorkflowHistory(() => database, auditRunId, owner.id, leaseToken);
    const event = { callId: `${auditRunId}:tool:1`, tool: "searchCompanies" as const, arguments: { limit: 1 }, timestamp: new Date().toISOString(), durationMs: 0 };
    await history.audit({ ...event, status: "started" });
    await history.audit({ ...event, status: "succeeded", result: { searchId: randomUUID(), source: "cached" } });
    assert.ok((await history.audit({ ...event, status: "started" }))?.replay.searchId);
    const incomplete = { ...event, callId: `${auditRunId}:tool:2` };
    await history.audit({ ...incomplete, status: "started" });
    await assert.rejects(history.audit({ ...incomplete, status: "started" }));
    assert.equal(await database.workflowEvent.count({ where: { runId: auditRunId, eventKey: `${incomplete.callId}:started` } }), 1);
    let modelCalls = 0; let providerCalls = 0;
    const fakeTools = Object.fromEntries(AGENT_TOOL_NAMES.map(name => [name, async () => {
      if (name !== "searchCompanies") throw new Error("Unexpected tool."); providerCalls++;
      return { searchId: randomUUID(), source: "live", companies: [{ domain: "synthetic.example.test", name: "Synthetic test company", prospectId: null }], sourceUrls: ["https://example.test/research"] };
    }])) as unknown as AgentToolServices;
    const researchExecutor = createWorkflowExecutor(() => database, checkpointer, { model: { version: "mock-model", generate: async () => {
      modelCalls++; return modelCalls === 1 ? '{"tool":"searchCompanies","arguments":{"limit":1}}' : '{"tool":"finish","arguments":{}}';
    } }, tools: () => fakeTools });
    assert.equal((await request("", "POST", { ...start, requestId: researchRunId, allowExternalResearch: true })).status, 202);
    await researchExecutor.execute(researchRunId);
    let researchDetail = (await (await request(`/${researchRunId}`)).json()).run;
    assert.equal(researchDetail.status, "paused", JSON.stringify(researchDetail)); assert.equal(researchDetail.state.stage, "research_review");
    assert.equal(providerCalls, 1); assert.equal(researchDetail.state.usage.toolCalls, 1);
    assert.equal((await request(`/${researchRunId}/resume`, "POST", { expectedVersion: 0 })).status, 202);
    await researchExecutor.execute(researchRunId);
    researchDetail = (await (await request(`/${researchRunId}`)).json()).run;
    assert.equal(researchDetail.status, "completed", JSON.stringify(researchDetail)); assert.equal(providerCalls, 1); assert.equal(modelCalls, 2);
    assert.equal(researchDetail.events.filter((event: { kind: string; details: { status?: string } }) => event.kind === "tool" && event.details.status === "succeeded").length, 1);
    assert.equal((await request("", "POST", { ...start, requestId: failureRunId, allowExternalResearch: true })).status, 202);
    await restarted.execute(failureRunId); // No model configured; no provider can be reached.
    const failed = (await (await request(`/${failureRunId}`)).json()).run;
    assert.equal(failed.status, "failed"); assert.equal(failed.errorCode, "model_unavailable");
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await checkpointer.deleteThread(runId); await checkpointer.deleteThread(auditRunId); await checkpointer.deleteThread(researchRunId); await checkpointer.deleteThread(failureRunId); await checkpointer.end();
    await database.user.deleteMany({ where: { email: { in: emails } } }); await database.$disconnect();
  }
});
