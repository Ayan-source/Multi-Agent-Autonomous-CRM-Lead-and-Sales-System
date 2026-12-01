import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDraftGroundingPrompt, buildGroundingContext, checkGroundedClaims } from "../src/services/ai/grounding.ts";
import type { KnowledgePassage } from "../src/services/knowledge-retrieval.service.ts";

const passage: KnowledgePassage = { chunkId: "a".repeat(64), documentId: "00000000-0000-4000-8000-000000000001", sourceName: "Synthetic product guide", version: "v1", sourceLocation: "guide.txt", text: "StockPilot tracks stock quantities. It supports CSV inventory exports.", position: 0, startOffset: 0, endOffset: 69, similarity: 0.8 };
test("grounding prompt supplies only bounded retrieved passages with immutable source references", async () => {
  const result = await buildDraftGroundingPrompt("What stock features are supplied?", [{ ...passage, privateSecret: "do-not-send" } as KnowledgePassage]);
  assert.ok(result.prompt.includes(passage.chunkId)); assert.ok(result.prompt.includes(passage.text));
  assert.doesNotMatch(result.prompt, /do-not-send/); assert.ok(Object.isFrozen(result.context.passages[0]));
  assert.throws(() => buildGroundingContext("Q", Array(11).fill(passage)));
  const large = Array.from({ length: 10 }, (_, index) => ({ ...passage, chunkId: index.toString(16).repeat(64), text: "x".repeat(1000) }));
  assert.equal(buildGroundingContext("Q", large).passages.length, 8);
});
test("verbatim product claims retain backend source metadata and still require human approval", () => {
  const context = buildGroundingContext("Stock features?", [passage]);
  const result = checkGroundedClaims({ claims: [{ text: "StockPilot tracks stock quantities.", chunkIds: [passage.chunkId] }] }, context);
  assert.equal(result.status, "supported"); assert.equal(result.requiresHumanReview, true);
  assert.equal(result.claims[0].citations[0].sourceLocation, "guide.txt");
  assert.equal(checkGroundedClaims({ claims: [{ text: "StockPilot tracks\nstock quantities.", chunkIds: [passage.chunkId] }] }, context).status, "supported");
});
test("invented capabilities, pricing and citation laundering are held rather than accepted", () => {
  const context = buildGroundingContext("Stock features?", [passage]);
  for (const claim of [{ text: "StockPilot guarantees 50 percent revenue growth.", chunkIds: [passage.chunkId] }, { text: "StockPilot tracks stock quantities.", chunkIds: ["b".repeat(64)] }, { text: "StockPilot tracks stock quantities.", chunkIds: [passage.chunkId], sourceLocation: "injected" }]) {
    assert.equal(checkGroundedClaims({ claims: [claim] }, context).status, "held");
  }
  const result = checkGroundedClaims({ claims: [{ text: "StockPilot costs 99 dollars a month.", chunkIds: [passage.chunkId] }] }, context);
  assert.equal(result.claims[0].supported, false); assert.deepEqual(result.claims[0].citations, []);
});
test("missing context, malformed model output and extra model fields remain held", () => {
  assert.equal(checkGroundedClaims({ claims: [] }, buildGroundingContext("Q", [])).status, "held");
  const context = buildGroundingContext("Q", [passage]);
  for (const value of ["not-json", {}, { claims: [], approved: true }, { claims: [] }, { claims: "bad" }, "x".repeat(16001)]) assert.equal(checkGroundedClaims(value, context).status, "held");
});
