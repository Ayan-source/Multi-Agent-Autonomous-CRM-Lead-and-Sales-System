import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { companySearchRequest, reviewedCompanyInput } from "../src/validators/company-search-request.validation.ts";
import { companyCriteriaHash } from "../src/services/company-search.service.ts";
import { searchBudgetLimits } from "../src/services/discovery-budget.service.ts";

test("company search requests derive ownership and cap results at three", () => {
  const profileId = randomUUID();
  assert.deepEqual(companySearchRequest({ profileId }), { profileId, limit: 3, refresh: false });
  assert.deepEqual(companySearchRequest({ profileId, limit: 1, refresh: true }), { profileId, limit: 1, refresh: true });
  for (const body of [{ profileId, limit: 4 }, { profileId, ownerId: randomUUID() }, { profileId, refresh: "true" }, { profileId: "bad" }]) assert.throws(() => companySearchRequest(body));
  assert.equal(reviewedCompanyInput({ domain: " DEMO.EXAMPLE.TEST " }), "demo.example.test");
  assert.throws(() => reviewedCompanyInput({ domain: "example.test", name: "Injected fact" }));
});
test("equivalent criteria share a cache hash and different criteria do not", () => {
  assert.equal(companyCriteriaHash({ query: "Retail   companies", countries: ["US", "PK"] }), companyCriteriaHash({ countries: ["PK", "US"], query: "Retail companies" }));
  assert.notEqual(companyCriteriaHash({ query: "Retail companies" }), companyCriteriaHash({ query: "Software companies" }));
});
test("application search allowance is bounded and configurable", () => {
  assert.deepEqual(searchBudgetLimits({}), { monthly: 20, daily: 5, userDaily: 3 });
  assert.equal(searchBudgetLimits({ HUNTER_MONTHLY_SEARCH_LIMIT: "10" }).monthly, 10);
  for (const value of ["0", "1.5", "10001", "unlimited"]) assert.throws(() => searchBudgetLimits({ HUNTER_MONTHLY_SEARCH_LIMIT: value }));
});
