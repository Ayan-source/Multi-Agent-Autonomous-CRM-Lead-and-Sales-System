import assert from "node:assert/strict";
import { test } from "node:test";
import { InputError, leadInput, pagination, profileInput } from "../src/validators/crm.validation.ts";

test("lead input normalizes email, preserves unknown facts, and rejects provider edits", () => {
  assert.deepEqual(leadInput({ email: " CONTACT@EXAMPLE.TEST ", industry: "" }), { email: "contact@example.test", industry: null });
  assert.deepEqual(leadInput({ jobTitle: " Sales Manager " }, true), { jobTitle: "Sales Manager" });
  for (const body of [{}, { email: "bad" }, { email: "a@example.test", provider: "hunter" }, { confidence: 100 }, null, []]) {
    assert.throws(() => leadInput(body), InputError);
  }
  assert.throws(() => leadInput({}, true), InputError);
});
test("pagination bounds query size and rejects malformed offsets", () => {
  assert.deepEqual(pagination({}), { take: 20, skip: 0 });
  assert.deepEqual(pagination({ limit: "100", offset: "20" }), { take: 100, skip: 20 });
  for (const query of [{ limit: "101" }, { limit: "0" }, { limit: ["1", "2"] }, { offset: "-1" }, { offset: "999999999999999999" }]) assert.throws(() => pagination(query), InputError);
});
test("business profiles require explicit targets and report field errors", () => {
  const input = { description: " Small software studio ", targetIndustries: ["Retail", "Retail"], regions: ["Pakistan"], companySize: "1-50", notes: "" };
  assert.deepEqual(profileInput(input), { ...input, description: "Small software studio", targetIndustries: ["Retail"], notes: null });
  assert.throws(() => profileInput({ ...input, targetIndustries: [], regions: [""] }), (error: unknown) => {
    assert.ok(error instanceof InputError); assert.ok(error.fields.targetIndustries); assert.ok(error.fields.regions); return true;
  });
  assert.throws(() => profileInput({ ...input, ownerId: "another-user" }), InputError);
});
