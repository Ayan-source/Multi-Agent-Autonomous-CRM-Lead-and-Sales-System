import assert from "node:assert/strict";
import { test } from "node:test";
import { hunterDemoResponses } from "../src/fixtures/hunter-demo.ts";
import { mapHunterDomainSearchResponse } from "../src/integrations/hunter-mapping.ts";

const retrievedAt = new Date("2026-11-29T12:00:00Z");

test("maps Hunter fields and source evidence without storing unrelated provider fields", () => {
  const result = mapHunterDomainSearchResponse({
    data: {
      domain: " EXAMPLE.TEST ",
      organization: " Example Company ",
      api_key: "never-store-this",
      emails: [{
        value: " ALEX@EXAMPLE.TEST ",
        first_name: " Alex ",
        last_name: " Example ",
        position: " Director ",
        confidence: 95,
        type: "personal",
        provenance: "found",
        api_key: "never-store-this",
        sources: [{
          uri: "https://example.test/team",
          domain: "example.test",
          extracted_on: "2026-01-01",
          last_seen_on: "2026-01-02",
          still_on_page: true,
        }],
        verification: { status: "valid", date: "2026-01-02" },
      }],
    },
  }, retrievedAt);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.company?.domain, "example.test");
  assert.equal(result.company?.name, "Example Company");
  assert.equal(result.company?.provider, "hunter");
  assert.equal(result.leads[0].email, "alex@example.test");
  assert.equal(result.leads[0].contactName, "Alex Example");
  assert.equal(result.leads[0].jobTitle, "Director");
  assert.equal(result.leads[0].confidence, 95);
  assert.equal(result.leads[0].retrievedAt.toISOString(), retrievedAt.toISOString());
  assert.equal(result.leads[0].verifiedAt?.toISOString(), "2026-01-02T00:00:00.000Z");
  assert.equal(result.leads[0].verificationStatus, "valid");
  assert.equal(result.leads[0].sourceEvidence.sources[0].uri, "https://example.test/team");
  assert.equal(result.leads[0].sourceEvidence.sources[0].lastSeenOn, "2026-01-02");
  assert.equal(result.leads[0].country, null);
  assert.equal(result.leads[0].industry, null);
  assert.deepEqual(result.rejected, []);
  assert.doesNotMatch(JSON.stringify(result), /never-store-this/);
});

test("preserves missing contact information and unknown verification outcomes", () => {
  const result = mapHunterDomainSearchResponse({
    data: {
      domain: "example.test",
      organization: null,
      emails: [
        { value: "contact@example.test" },
        { value: "sam@example.test", last_name: " Example ", verification: { status: "future-status" } },
      ],
    },
  }, retrievedAt);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.company?.name, null);
  assert.equal(result.company?.headcount, null);
  assert.equal(result.leads[0].contactName, null);
  assert.equal(result.leads[0].jobTitle, null);
  assert.equal(result.leads[0].confidence, null);
  assert.equal(result.leads[0].verifiedAt, null);
  assert.equal(result.leads[0].verificationStatus, null);
  assert.deepEqual(result.leads[0].sourceEvidence.sources, []);
  assert.equal(result.leads[1].contactName, "Example");
  assert.equal(result.leads[1].verificationStatus, "future-status");
});

test("accepts Hunter's empty result response", () => {
  assert.deepEqual(mapHunterDomainSearchResponse({
    data: { domain: null, organization: null, emails: [] },
  }, retrievedAt), { ok: true, company: null, leads: [], rejected: [] });
});

test("rejects malformed responses instead of reporting them as empty searches", () => {
  for (const payload of [
    null, [], {}, { errors: [{ details: "secret" }] },
    { data: { domain: "https://example.test", emails: [] } },
    { data: { domain: "example.test", emails: "invalid" } },
    { data: { domain: null, emails: [{ value: "alex@example.test" }] } },
  ]) {
    const result = mapHunterDomainSearchResponse(payload, retrievedAt);
    assert.equal(result.ok, false);
    assert.doesNotMatch(JSON.stringify(result), /secret/);
  }
});

test("rejects invalid contacts individually with field errors and keeps valid contacts", () => {
  const invalidContacts = [
    { value: "private-secret" },
    { value: "alex@example.test", first_name: 123 },
    { value: "alex@example.test", confidence: 101 },
    { value: "alex@example.test", confidence: 1.5 },
    { value: "alex@example.test", sources: "private-secret" },
    { value: "alex@example.test", sources: [{ uri: "javascript:private-secret" }] },
    { value: "alex@example.test", sources: [{ uri: "https://user:private-secret@example.test/" }] },
    { value: "alex@example.test", verification: { date: "2026-02-30" } },
    { value: "alex@example.test", verification: { date: "not-a-date" } },
    { value: "alex@example.test", sources: [{ uri: "https://example.test", still_on_page: "yes" }] },
  ];
  const result = mapHunterDomainSearchResponse({
    data: {
      domain: "example.test",
      emails: [...invalidContacts, { value: "valid@example.test" }],
    },
  }, retrievedAt);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.leads.length, 1);
  assert.equal(result.leads[0].email, "valid@example.test");
  assert.equal(result.rejected.length, invalidContacts.length);
  assert.deepEqual(result.rejected.map((entry) => entry.index), invalidContacts.map((_, index) => index));
  assert.doesNotMatch(JSON.stringify(result.rejected), /private-secret|alex@example.test/);
});

test("validates the retrieval timestamp", () => {
  const result = mapHunterDomainSearchResponse(hunterDemoResponses[0], new Date("invalid"));
  assert.deepEqual(result, { ok: false, reason: "retrievedAt must be a valid date." });
});

test("synthetic seed fixtures are valid, repeatable, and confined to reserved domains", () => {
  let leadCount = 0;
  for (const fixture of hunterDemoResponses) {
    const result = mapHunterDomainSearchResponse(fixture, retrievedAt);
    assert.deepEqual(result, mapHunterDomainSearchResponse(fixture, retrievedAt));
    assert.equal(result.ok, true);
    if (!result.ok) continue;
    assert.match(result.company!.domain, /\.example\.test$/);
    assert.deepEqual(result.rejected, []);
    for (const lead of result.leads) {
      assert.match(lead.email, /\.example\.test$/);
    }
    leadCount += result.leads.length;
  }
  assert.equal(leadCount, 3);
});
