import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createAgentTools, agentToolSchema, type AgentToolEvent, type AgentToolServices } from "../src/services/ai/agent-tools.ts";
import { initialWorkflowState, applyWorkflowUpdate } from "../src/services/ai/workflow-state.ts";
import { agentToolInput, agentToolOutput, agentResearchDecision } from "../src/validators/agent-tools.validation.ts";
import { ModelError } from "../src/services/ai/model.ts";

const services = (run: (name: string) => void = () => {}): AgentToolServices => {
  const invoke = async (name: string) => { run(name); return { status: "ok" }; };
  return { findLeads: () => invoke("findLeads"), scoreLead: () => invoke("scoreLead"), retrieveKnowledge: () => invoke("retrieveKnowledge"),
    saveCrmActivity: () => invoke("saveCrmActivity"), searchCompanies: () => invoke("searchCompanies"),
    findBusinessContacts: () => invoke("findBusinessContacts"), verifyBusinessEmail: () => invoke("verifyBusinessEmail") };
};
const initial = () => initialWorkflowState(randomUUID(), randomUUID());
test("research preserves a safe model rate-limit error without retrying or executing a tool", async () => {
  let calls = 0;
  const set = createAgentTools(initial(), services(() => calls++), async () => {}, true);
  const error = new ModelError("Model rate allowance exhausted.", "model_rate_limited");
  await assert.rejects(set.select({ version: "mock", generate: async () => { throw error; } }, {}), value => value === error);
  assert.equal(calls, 0);
});
test("company discovery, paid contacts and saved-lead limits remain independent", () => {
  assert.deepEqual(agentToolInput("searchCompanies", {}), { limit: 100 });
  assert.deepEqual(agentToolInput("findBusinessContacts", { prospectId: randomUUID(), limit: 10 }).limit, 10);
  assert.throws(() => agentToolInput("searchCompanies", { limit: 101 }));
  assert.throws(() => agentToolInput("findBusinessContacts", { prospectId: randomUUID(), limit: 11 }));
  assert.throws(() => agentToolInput("findLeads", { limit: 10 }));
  assert.equal(agentToolSchema("searchCompanies").properties.limit?.maximum, 100);
});
test("tool validation rejects injected ownership, unbounded input and fabricated actions", () => {
  for (const [name, value] of [["searchCompanies", { ownerId: randomUUID() }], ["findLeads", { limit: 4 }], ["scoreLead", { leadId: "bad" }], ["retrieveKnowledge", { question: "x".repeat(1001) }], ["saveCrmActivity", { leadId: randomUUID(), type: "approved" }]] as const) assert.throws(() => agentToolInput(name, value));
  assert.throws(() => agentResearchDecision('{"tool":"deleteDatabase","arguments":{}}'));
  assert.throws(() => agentResearchDecision('{"tool":"finish","arguments":{"ownerId":"x"}}'));
  assert.deepEqual(agentToolInput("findLeads", {}), { limit: 3 });
  assert.throws(() => agentToolOutput("findLeads", { leadIds: ["fabricated"] }));
  assert.throws(() => agentToolOutput("scoreLead", { score: NaN }));
  assert.deepEqual(agentToolOutput("findLeads", { leadIds: [], apiKey: "discard" }), { leadIds: [] });
});
test("LangChain tools enforce external permission, per-run leads and auditable bounded results", async () => {
  const events: AgentToolEvent[] = []; let calls = 0; const state = initial(); const leadId = randomUUID();
  const mock = services(() => calls++);
  mock.searchCompanies = async () => ({ searchId: randomUUID(), source: "cached", companies: [], sourceUrls: ["https://example.test/source?api_key=secret", "file:///private", "https://secret:pass@example.test/"], apiKey: "secret", contacts: [{ email: "private@example.test" }] });
  const denied = createAgentTools(state, mock, async event => { events.push(event); });
  await assert.rejects(denied.tools.find(tool => tool.name === "searchCompanies")!.invoke({ limit: 1 }));
  await assert.rejects(denied.tools.find(tool => tool.name === "scoreLead")!.invoke({ leadId })); assert.equal(calls, 0); assert.equal(events.length, 0);
  const allowed = createAgentTools(state, mock, async event => { events.push(event); }, true);
  await allowed.tools.find(tool => tool.name === "searchCompanies")!.invoke({ limit: 1 });
  assert.deepEqual(events.map(event => event.status), ["started", "succeeded"]);
  assert.deepEqual(events[1].result?.sourceUrls, ["https://example.test/source"]);
  assert.doesNotMatch(JSON.stringify(events), /secret|private@example/);
  assert.equal(allowed.state().usage.toolCalls, 1);
});
test("mock model selects a real external tool using validated JSON and spends a bounded model call", async () => {
  const set = createAgentTools(initial(), services(), async () => {}, true);
  const decision = await set.select({ version: "fake", generate: async prompt => {
    assert.match(prompt, /searchCompanies/); assert.match(prompt, /untrusted data/);
    return '{"tool":"searchCompanies","arguments":{"limit":1}}';
  } }, { stage: "needs_research" });
  assert.equal(decision.tool, "searchCompanies"); assert.equal(set.state().usage.modelCalls, 1);
  const unavailable = createAgentTools(initial(), services(), async () => {});
  await assert.rejects(unavailable.select({ version: "fake", generate: async () => '{"tool":"searchCompanies","arguments":{}}' }, {}));
  assert.equal(unavailable.state().errorCode, "invalid_output");
});
test("audit reservations fail closed and tool errors are replaced by safe error codes", async () => {
  let calls = 0; const denied = createAgentTools(initial(), services(() => calls++), async () => { throw new Error("audit unavailable"); });
  await assert.rejects(denied.tools[0].invoke({ limit: 1 })); assert.equal(calls, 0);
  const events: AgentToolEvent[] = []; const mock = services(); mock.findLeads = async () => { throw new Error("API_KEY=secret"); };
  const tools = createAgentTools(initial(), mock, async event => { events.push(event); });
  await assert.rejects(tools.tools[0].invoke({ limit: 1 }), /Agent tool failed/);
  assert.equal(events[1].errorCode, "tool_failed"); assert.doesNotMatch(JSON.stringify(events), /secret/);
  assert.equal(tools.state().stage, "failed");
});
test("exhausted tool budgets prevent backend calls", async () => {
  let calls = 0; const state = initial();
  const set = createAgentTools(applyWorkflowUpdate(state, { usage: { ...state.usage, toolCalls: 10 } }), services(() => calls++), async () => {});
  await assert.rejects(set.tools[0].invoke({ limit: 1 })); assert.equal(calls, 0);
  assert.equal(set.state().errorCode, "budget_exceeded");
});

test("a bounded discovery allowlist cannot select email verification or other extra tools",async()=>{
  const set=createAgentTools(initial(),services(),async()=>{},true,35000,["searchCompanies","findBusinessContacts"]);
  assert.deepEqual(set.tools.map(tool=>tool.name),["searchCompanies","findBusinessContacts"]);
  await assert.rejects(set.select({version:"fake",generate:async()=>JSON.stringify({tool:"verifyBusinessEmail",arguments:{leadId:randomUUID()}})},{}));
});
test("a hanging tool times out without retrying or logging its raw failure", async () => {
  let calls = 0; const mock = services(); const events: AgentToolEvent[] = [];
  mock.findLeads = async () => { calls++; return new Promise(() => {}); };
  const set = createAgentTools(initial(), mock, async event => { events.push(event); }, false, 10);
  await assert.rejects(set.tools[0].invoke({ limit: 1 }), /Agent tool failed/);
  assert.equal(calls, 1); assert.equal(events.at(-1)?.status, "failed"); assert.equal(set.state().stage, "failed");
});
