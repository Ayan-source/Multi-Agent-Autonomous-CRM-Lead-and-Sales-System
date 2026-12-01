import assert from "node:assert/strict";
import { test } from "node:test";
import { candidateFacts } from "../src/services/candidates.service.ts";
import { candidateQuery } from "../src/validators/candidates.validation.ts";

test("candidate facts use stored values only with explicit field sources", () => {
  const missing = candidateFacts({ industry: null, country: null, jobTitle: null, company: null });
  assert.deepEqual(missing.facts, { industry: null, country: null, jobTitle: null, companySize: null });
  const facts = candidateFacts({ industry: "Lead industry", country: " ", jobTitle: "Owner", company: { industry: "Other", country: "Pakistan", headcount: "11-50" } });
  assert.equal(facts.facts.industry, "Lead industry"); assert.equal(facts.sources.industry, "CRM lead field");
  assert.equal(facts.facts.country, "Pakistan"); assert.equal(facts.sources.country, "Stored company field");
  assert.equal(facts.facts.companySize, "11-50");
});

test("candidate queries are bounded and cannot inject ownership or ICP facts", () => {
  assert.deepEqual(candidateQuery({}), { take: 20, skip: 0 });
  for (const query of [{ limit: "101" }, { limit: "0" }, { offset: "-1" }, { offset: "100001" }, { ownerId: "other" }, { industry: "Retail" }]) assert.throws(() => candidateQuery(query));
});
