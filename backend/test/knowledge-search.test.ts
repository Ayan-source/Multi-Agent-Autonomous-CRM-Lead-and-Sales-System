import assert from "node:assert/strict";
import { test } from "node:test";
import { knowledgeSearchInput } from "../src/validators/knowledge-search.validation.ts";

const profileId = "00000000-0000-4000-8000-000000000001";
test("knowledge search requires bounded owned-profile criteria without client model/threshold/owner overrides", () => {
  assert.deepEqual(knowledgeSearchInput({ profileId, question: " Product question " }), { profileId, question: "Product question", limit: 5, documentIds: undefined });
  for (const input of [{ profileId: "bad", question: "Q" }, { profileId, question: " " }, { profileId, question: "x".repeat(1001) }, { profileId, question: "Q", limit: 11 }, { profileId, question: "Q", ownerId: profileId }, { profileId, question: "Q", minSimilarity: 0 }, { profileId, question: "Q", documentIds: [] }, { profileId, question: "Q", documentIds: [profileId, profileId] }, { profileId, question: "\ud800" }]) assert.throws(() => knowledgeSearchInput(input));
});
