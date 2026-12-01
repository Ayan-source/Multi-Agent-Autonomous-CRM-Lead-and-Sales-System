import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryForScore, matchLead, scoreLead, SCORE_WEIGHTS } from "../src/services/scoring.service.ts";
const icp = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic target", unknowns: ["Intent unknown"] };
test("lead matching never confirms missing industry or a mismatched region", () => {
  assert.equal(matchLead({ country: "Pakistan" }, icp).status, "uncertain");
  assert.equal(matchLead({ industry: "Retail", country: "France" }, icp).status, "excluded");
  assert.equal(matchLead({ industry: " retail ", country: "pakistan" }, icp).status, "matched");
});

test("score policy covers exact boundaries and every factor without treating unknowns as zero-fit proof", () => {
  assert.equal(categoryForScore(39), "Low Fit"); assert.equal(categoryForScore(40), "Medium Fit");
  assert.equal(categoryForScore(74), "Medium Fit"); assert.equal(categoryForScore(75), "High Fit");
  assert.equal(Object.values(SCORE_WEIGHTS).reduce((sum, points) => sum + points, 0), 100);
  for (const [field, value] of Object.entries({ industry: "Retail", country: "Pakistan", companySize: "1-50", jobTitle: "Owner" })) {
    const result = scoreLead({ [field]: value }, icp);
    assert.equal(result.score, SCORE_WEIGHTS[field as keyof typeof SCORE_WEIGHTS]);
    assert.equal(result.possibleScore, 100); assert.equal(result.uncertain, true);
  }
  assert.equal(scoreLead({ industry: "  reTAil ", country: "Pakistan", jobTitle: " Owner " }, icp).score, 80);
});

test("company size uses range containment; partial overlap and unknown labels remain uncertain", () => {
  const status = (size: string, target = "1-50") => scoreLead({ companySize: size }, { ...icp, companySize: target }).factors.find(factor => factor.field === "companySize")!.status;
  assert.equal(status("11-50"), "matched"); assert.equal(status("20 employees"), "matched");
  assert.equal(status("51-200"), "mismatched"); assert.equal(status("1-100"), "unknown");
  assert.equal(status("Small", "1-50"), "unknown"); assert.equal(status("10001+", "1000+"), "matched");
  assert.equal(status("50-1"), "unknown");
});
test("rule weights, unknown data, and threshold boundaries are deterministic", () => {
  const full = { industry: "Retail", country: "Pakistan", companySize: "1-50", jobTitle: "Owner" };
  assert.equal(scoreLead(full, icp).score, 100);
  assert.equal(scoreLead(full, icp).uncertain, false);
  assert.equal(scoreLead({}, icp).score, 0);
  assert.equal(scoreLead({}, icp).possibleScore, 100);
  assert.equal(scoreLead({}, icp).uncertain, true);
  assert.equal(scoreLead({ ...full, country: "France" }, icp).score, 75);
  assert.equal(scoreLead({ ...full, country: "France" }, icp).category, "High Fit");
  assert.equal(scoreLead({ ...full, country: "France" }, icp).uncertain, true);
  assert.equal(scoreLead({ ...full, industry: "Other", country: "France" }, icp).score, 40);
  assert.equal(scoreLead({ ...full, industry: "Other", country: "France" }, icp).category, "Medium Fit");
  assert.equal(scoreLead({ industry: "Other", country: "France", companySize: "Other", jobTitle: "Other" }, icp).category, "Low Fit");
  assert.deepEqual(scoreLead(full, icp), scoreLead(full, icp));
});
