import assert from "node:assert/strict";
import { test } from "node:test";
import { leadListFilter, workflowListFilter, LEAD_FILTERS } from "../src/validators/dashboard-filters.validation.ts";
test("dashboard destinations accept only supported owner-scoped list filters", () => {
  assert.equal(leadListFilter(undefined), "all");
  for (const filter of LEAD_FILTERS) assert.equal(leadListFilter(filter), filter);
  assert.equal(workflowListFilter("active"), "active");
  for (const value of ["private", [], {}, true, "qualified&ownerId=other"]) assert.throws(() => leadListFilter(value));
  for (const value of ["failed", [], {}, true]) assert.throws(() => workflowListFilter(value));
});
