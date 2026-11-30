import assert from "node:assert/strict";
import { test } from "node:test";
import { matchLead, scoreLead } from "../src/services/scoring.service.ts";
const icp = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic target", unknowns: ["Intent unknown"] };
test("lead matching never confirms missing industry or a mismatched region", () => {
  assert.equal(matchLead({ country: "Pakistan" }, icp).status, "uncertain");
  assert.equal(matchLead({ industry: "Retail", country: "France" }, icp).status, "excluded");
  assert.equal(matchLead({ industry: " retail ", country: "pakistan" }, icp).status, "matched");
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
