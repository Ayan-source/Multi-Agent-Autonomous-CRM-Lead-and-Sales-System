import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { parseOutreach, generateOutreach } from "../src/services/ai/outreach.ts";
import { draftInput } from "../src/validators/outreach.validation.ts";
import type { KnowledgePassage } from "../src/services/knowledge-retrieval.service.ts";
const passage: KnowledgePassage = { chunkId: "a".repeat(64), documentId: randomUUID(), text: "StockPilot provides inventory reorder reminders.", sourceName: "Synthetic notes", version: "v1", sourceLocation: "notes.txt", position: 0, startOffset: 0, endOffset: 48, similarity: 1 };
const facts = { contactName: "Sam", jobTitle: "Owner", companyName: "Synthetic Shop", provider: "synthetic" };
const output = (text = passage.text) => JSON.stringify({ subject: "introduction", tone: "professional", cta: "short_call", claims: [{ text, chunkIds: [passage.chunkId] }] });
test("draft model selects source excerpts while backend renders bounded subject, facts and CTA", async () => {
  const result = await generateOutreach(facts, [passage], { version: "fake", generate: async prompt => {
    assert.match(prompt, /untrusted data/); assert.match(prompt, /Synthetic Shop/); return output();
  } });
  assert.equal(result.status, "pending_review"); assert.equal(result.subject, "A quick introduction");
  assert.match(result.body, /Hi Sam/); assert.match(result.body, /Owner at Synthetic Shop/); assert.match(result.body, /inventory reorder reminders/);
  assert.equal(result.grounding.claims[0].citations[0].documentId, passage.documentId);
});
test("invented claims are held and model cannot supply its own body, subject or approval", () => {
  const held = parseOutreach(output("StockPilot guarantees a 50 percent revenue increase."), facts, [passage]);
  assert.equal(held.status, "held"); assert.doesNotMatch(held.body, /50 percent/);
  assert.throws(() => parseOutreach(JSON.stringify({ ...JSON.parse(output()), body: "invented", approved: true }), facts, [passage]));
  assert.throws(() => parseOutreach(output().replace('"introduction"', '"Guaranteed results"'), facts, [passage]));
  assert.equal(parseOutreach(output(), facts, []).status, "held");
});
test("draft requests reject caller supplied owners, bodies, source runs and approval", () => {
  const request = { qualificationId: randomUUID(), requestId: randomUUID() };
  assert.deepEqual(draftInput(request), request);
  for (const field of ["ownerId", "body", "sourceRunId", "approved"]) assert.throws(() => draftInput({ ...request, [field]: "injected" }));
});
