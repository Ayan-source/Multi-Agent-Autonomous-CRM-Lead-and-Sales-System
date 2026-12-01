import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreLead, matchLead } from "../src/services/scoring.service.ts";
import { explainMatching, explanationPrompt, parseExplanation } from "../src/services/ai/matching-explanation.ts";
import { qualificationGate } from "../src/services/qualifications.service.ts";
import { qualificationInput, reviewDecisionInput } from "../src/validators/qualifications.validation.ts";

const icp = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Test", unknowns: ["Intent unknown"] };
const evidence = { scoring: scoreLead({ jobTitle: "Owner" }, icp), matching: matchLead({ jobTitle: "Owner" }, icp) };

test("model explanations can only prioritize known factors and must retain every required warning", async () => {
  const model = { version: "fake", generate: async () => JSON.stringify({ factorIds: ["jobTitle", "industry"], cautionCodes: ["missing_evidence"] }) };
  const result = await explainMatching(evidence, model);
  assert.equal(result.status, "ready"); assert.equal(result.factors[0].field, "jobTitle");
  assert.equal(result.factors.length, 4); assert.equal(result.cautions.length, 1);
  assert.equal(evidence.scoring.score, 20);
  assert.ok(result.factors.every(factor => evidence.scoring.factors.includes(factor)));
  const prompt = explanationPrompt({ ...evidence, privateIdentity: "do-not-send" } as typeof evidence);
  assert.doesNotMatch(prompt, /do-not-send/);
});

test("invented facts, numeric overrides, missing warnings and unknown references are rejected", async () => {
  for (const body of [{ factorIds: ["revenue"], cautionCodes: ["missing_evidence"] }, { factorIds: ["industry"], cautionCodes: [] }, { factorIds: ["industry"], cautionCodes: ["missing_evidence"], score: 100 }, { factorIds: ["industry"], cautionCodes: ["missing_evidence"], summary: "Invented budget" }, { factorIds: ["industry", "industry"], cautionCodes: ["missing_evidence"] }]) {
    assert.throws(() => parseExplanation(JSON.stringify(body), evidence));
    assert.equal((await explainMatching(evidence, { version: "fake", generate: async () => JSON.stringify(body) })).status, "unavailable");
  }
  assert.equal(evidence.scoring.score, 20);
});

test("missing and failing models preserve authoritative rule evidence without provider details", async () => {
  assert.equal((await explainMatching(evidence)).status, "unavailable");
  const failed = await explainMatching(evidence, { version: "fake", generate: async () => { throw new Error("private-secret"); } });
  assert.equal(failed.status, "unavailable"); assert.doesNotMatch(JSON.stringify(failed), /private-secret/);
  assert.deepEqual(failed.factors, evidence.scoring.factors);
});

test("qualification and decision bodies cannot inject ownership, scores, approval or source run", () => {
  const icpId = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(qualificationInput({ icpId }), { icpId });
  for (const body of [{}, { icpId: "bad" }, { icpId, score: 100 }, { icpId, ownerId: "injected" }, { icpId, sourceRunId: icpId }]) assert.throws(() => qualificationInput(body));
  assert.deepEqual(reviewDecisionInput({ decision: "approved", reason: " Reviewed evidence " }), { decision: "approved", reason: "Reviewed evidence" });
  for (const body of [{ decision: "pending", reason: "No" }, { decision: "approved", reason: " " }, { decision: "approved", reason: "x".repeat(1001) }, { decision: "approved", reason: "Yes", decidedById: "injected" }]) assert.throws(() => reviewDecisionInput(body));
});

test("fit gating requires a current non-excluded qualification and approval for uncertain evidence", () => {
  assert.equal(qualificationGate({ matchStatus: "matched", uncertain: false }, undefined, false).status, "ready");
  assert.equal(qualificationGate({ matchStatus: "uncertain", uncertain: true }, "pending", false).status, "pending_review");
  assert.equal(qualificationGate({ matchStatus: "uncertain", uncertain: true }, "approved", false).status, "ready");
  assert.equal(qualificationGate({ matchStatus: "uncertain", uncertain: true }, "rejected", false).status, "blocked");
  assert.equal(qualificationGate({ matchStatus: "excluded", uncertain: true }, "approved", false).status, "blocked");
  assert.equal(qualificationGate({ matchStatus: "matched", uncertain: false }, "approved", true).status, "blocked");
});
