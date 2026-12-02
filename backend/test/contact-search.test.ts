import assert from "node:assert/strict";
import { test } from "node:test";
import { contactImportInput, contactLookupRequest } from "../src/validators/contact-search.validation.ts";
import { hunterToolLimits } from "../src/services/hunter-budget.service.ts";

test("contact routes accept bounded requests and derive company/owner from server state", () => {
  assert.deepEqual(contactLookupRequest({}), { limit: 10, refresh: false });
  assert.deepEqual(contactLookupRequest({ limit: 1, refresh: true }), { limit: 1, refresh: true });
  for (const input of [{ limit: 11 }, { limit: "1" }, { refresh: "true" }, { domain: "injected.test" }, { ownerId: "injected" }]) assert.throws(() => contactLookupRequest(input));
  assert.equal(contactImportInput({ email: " ALEX@EXAMPLE.TEST " }), "alex@example.test");
  for (const input of [{}, { email: "bad" }, { email: "alex@example.test", confidence: 100 }, { email: "alex@example.test", ownerId: "injected" }]) assert.throws(() => contactImportInput(input));
});

test("contact and verification budgets use independently bounded configuration", () => {
  assert.deepEqual(hunterToolLimits("contacts", {}), { monthly: 10, daily: 3, userDaily: 2 });
  const env = { HUNTER_CONTACT_MONTHLY_LIMIT: "12", HUNTER_CONTACT_DAILY_LIMIT: "4", HUNTER_CONTACT_USER_DAILY_LIMIT: "3" };
  assert.deepEqual(hunterToolLimits("contacts", env), { monthly: 12, daily: 4, userDaily: 3 });
  assert.deepEqual(hunterToolLimits("verification", env), { monthly: 10, daily: 3, userDaily: 2 });
  for (const value of ["0", "-1", "1.5", "10001", ""]) assert.throws(() => hunterToolLimits("contacts", { HUNTER_CONTACT_DAILY_LIMIT: value }));
});
