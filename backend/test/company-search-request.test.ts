import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { companySearchRequest, reviewedCompanyInput } from "../src/validators/company-search-request.validation.ts";
import { companyCriteriaHash } from "../src/services/company-search.service.ts";

test("company search requests derive ownership and allow the free Discover page of 100 companies", () => {
  const profileId = randomUUID();
  assert.deepEqual(companySearchRequest({ profileId }), { profileId, limit: 100, refresh: false });
  assert.deepEqual(companySearchRequest({ profileId, limit: 1, refresh: true }), { profileId, limit: 1, refresh: true });
  for (const body of [{ profileId, limit: 101 }, { profileId, ownerId: randomUUID() }, { profileId, refresh: "true" }, { profileId: "bad" }]) assert.throws(() => companySearchRequest(body));
  assert.equal(reviewedCompanyInput({ domain: " DEMO.EXAMPLE.TEST " }), "demo.example.test");
  assert.throws(() => reviewedCompanyInput({ domain: "example.test", name: "Injected fact" }));
});
test("equivalent criteria share a cache hash and different criteria do not", () => {
  assert.equal(companyCriteriaHash({ query: "Retail   companies", countries: ["US", "PK"] }), companyCriteriaHash({ countries: ["PK", "US"], query: "Retail companies" }));
  assert.notEqual(companyCriteriaHash({ query: "Retail companies" }), companyCriteriaHash({ query: "Software companies" }));
});
