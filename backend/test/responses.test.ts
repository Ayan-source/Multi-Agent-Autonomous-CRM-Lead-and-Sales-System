import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { classifyReply, suggestReply } from "../src/services/ai/reply-classification.ts";
import { responseInput, followUpDecisionInput } from "../src/validators/responses.validation.ts";
test("clear simulated replies route explicitly and ambiguous or contradictory replies require review", () => {
  for (const [text, expected] of [["Interested", "interested"], ["I'm interested, schedule a call", "interested"], ["No thanks, not interested", "not_interested"], ["Reach out next month", "follow_up_required"], ["Please unsubscribe me", "unsubscribe"], ["I'm interested but do not contact me again", "unsubscribe"], ["Maybe, I'm not sure", "review_needed"], ["I'm interested but also not interested", "review_needed"], ["Do not unsubscribe me", "review_needed"], ["What does that mean?", "review_needed"]]) assert.equal(classifyReply(text), expected, text);
});
test("model reply advice requires a real source quote and is only a suggestion", async () => {
  const text = "Can you explain the integration?";
  const result = await suggestReply(text, { version: "fake", generate: async prompt => { assert.match(prompt, /requires human review/); return JSON.stringify({ classification: "interested", evidence: "explain the integration" }); } });
  assert.equal(result?.classification, "interested"); assert.equal(classifyReply(text), "review_needed");
  for (const raw of ['{"classification":"unsubscribe","evidence":"invented"}', '{"classification":"interested","evidence":"explain","approved":true}', "broken"]) assert.equal(await suggestReply(text, { version: "fake", generate: async () => raw }), null);
});
test("reply and review inputs reject injected ownership and automatic action fields", () => {
  const request = { activityId: randomUUID(), requestId: randomUUID(), text: "Interested" };
  assert.deepEqual(responseInput(request), request);
  for (const key of ["ownerId", "sourceRunId", "classification", "send"]) assert.throws(() => responseInput({ ...request, [key]: true }));
  assert.throws(() => followUpDecisionInput({ decision: "approved", reason: "Checked reply", classification: "review_needed" }));
});
