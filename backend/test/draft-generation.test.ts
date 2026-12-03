import assert from "node:assert/strict";
import { test } from "node:test";
import { boundedDraftRetrieval, generationInterrupted } from "../src/utils/draft-generation.ts";
import { followUpPreparationInput } from "../src/validators/responses.validation.ts";

test("interrupted generation is distinguished from an active attempt and never silently retried", async () => {
  const now = Date.now();
  assert.equal(generationInterrupted({ status: "generating", createdAt: new Date(now - 121000) }, now), true);
  assert.equal(generationInterrupted({ status: "generating", createdAt: new Date(now - 1000) }, now), false);
  assert.equal(generationInterrupted({ status: "pending_review", createdAt: new Date(0) }, now), false);
  await assert.rejects(boundedDraftRetrieval(new Promise<never>(() => {}), 5), /retrieval timed out/);
  assert.equal(await boundedDraftRetrieval(Promise.resolve("sources"), 5), "sources");
  assert.deepEqual(followUpPreparationInput({}), { retryDraftId: undefined });
  assert.throws(() => followUpPreparationInput({ ownerId: "other" }));
  assert.throws(() => followUpPreparationInput({ retryDraftId: "invalid" }));
});
