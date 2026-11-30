import assert from "node:assert/strict";
import { test } from "node:test";
import { generateIcp, icpPrompt, parseIcp } from "../src/services/ai/icp.ts";
import { callModel, ModelError } from "../src/services/ai/model.ts";
const profile = { description: "Synthetic software studio", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", notes: null };
export const content = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Retail is the supplied target.", unknowns: ["Buying intent has not been established."] };

test("ICP prompt uses validated profile facts without serializing extra configuration", () => {
  const prompt = icpPrompt({ ...profile, apiKey: "do-not-copy-this" } as typeof profile);
  assert.ok(prompt.includes(profile.description));
  assert.ok(!prompt.includes("do-not-copy-this"));
  assert.ok(prompt.includes("untrusted data"));
});
test("ICP JSON rejects new targets, wrong size, extra traits, and invalid JSON", () => {
  assert.deepEqual(parseIcp(JSON.stringify(content), profile), content);
  for (const value of [{ ...content, regions: ["Invented region"] }, { ...content, revenue: "100m" }, { ...content, companySize: "5000" }, { ...content, unknowns: [] }, { ...content, jobRoles: [] }]) {
    assert.throws(() => parseIcp(JSON.stringify(value), profile));
  }
  assert.throws(() => parseIcp("```json\n{}\n```", profile));
});
test("fake model needs no credentials and preserves prompt/model version", async () => {
  const result = await generateIcp(profile, { version: "test-model-v1", generate: async () => JSON.stringify(content) });
  assert.deepEqual(result.content, content); assert.equal(result.modelVersion, "test-model-v1"); assert.equal(result.promptVersion, "icp-v1");
});
test("model calls bound time/output and hide provider failures", async () => {
  await assert.rejects(callModel({ version: "test", generate: () => new Promise(() => {}) }, "prompt", 5), /timed out/);
  await assert.rejects(callModel({ version: "test", generate: async () => "x".repeat(16001) }, "prompt"), /oversized/);
  await assert.rejects(callModel({ version: "test", generate: async () => { throw new Error("secret key"); } }, "prompt"), (error: unknown) => {
    assert.ok(error instanceof ModelError); assert.ok(!error.message.includes("secret")); return true;
  });
});
