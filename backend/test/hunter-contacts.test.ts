import assert from "node:assert/strict";
import { test } from "node:test";
import { createHunterContactsClient, contactSearchInput } from "../src/integrations/hunter-contacts.ts";
import { HunterError } from "../src/integrations/hunter-discover.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const payload = (emails: unknown[] = []) => ({ data: { domain: "example.test", organization: "Example", emails } });
const hasCode = (code: string) => (error: unknown) => error instanceof HunterError && error.code === code;

test("contact lookup validates domains and small limits before spending a request", async () => {
  let calls = 0;
  const client = createHunterContactsClient({ apiKey: "fake", fetcher: async () => { calls++; return json(payload()); } });
  for (const domain of ["", "https://example.test", "example.test/path", "127.0.0.1", "example.test?api_key=injected", "user@example.test"]) {
    await assert.rejects(client.findBusinessContacts(domain, 1));
  }
  for (const limit of [0, 11, 1.5, NaN]) await assert.rejects(client.findBusinessContacts("example.test", limit));
  await assert.rejects(createHunterContactsClient().findBusinessContacts("example.test", 1), hasCode("NOT_CONFIGURED"));
  assert.equal(calls, 0);
  assert.deepEqual(contactSearchInput(" EXAMPLE.TEST "), { domain: "example.test", limit: 10 });
});

test("contact lookup uses header auth and retains only mapped evidence and available fields", async () => {
  const client = createHunterContactsClient({ apiKey: "fake-secret", now: () => 0, fetcher: async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://api.hunter.io/v2/domain-search");
    assert.deepEqual([...url.searchParams], [["domain", "example.test"], ["limit", "2"]]);
    assert.equal(options.method, "GET"); assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).get("X-API-KEY"), "fake-secret");
    return json({ ...payload([
      { value: " ALEX@EXAMPLE.TEST ", first_name: "Alex", position: "Director", confidence: 91,
        sources: [{ uri: "https://example.test/team", extracted_on: "2026-01-01" }],
        verification: { status: "accept_all", date: "2026-01-01" }, api_key: "fake-secret" },
      { value: "info@example.test" },
    ]), meta: { params: { api_key: "fake-secret" } } });
  } });
  const result = await client.findBusinessContacts(" EXAMPLE.TEST ", 2);
  assert.equal(result.contacts.length, 2);
  assert.equal(result.contacts[0].email, "alex@example.test");
  assert.equal(result.contacts[0].confidence, 91);
  assert.equal(result.contacts[0].verificationStatus, "accept_all");
  assert.equal(result.contacts[0].verifiedAt?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(result.contacts[0].sourceEvidence.sources[0].uri, "https://example.test/team");
  assert.equal(result.contacts[0].country, null); assert.equal(result.contacts[0].industry, null);
  assert.equal(result.contacts[1].contactName, null); assert.equal(result.contacts[1].jobTitle, null);
  assert.equal(result.retrievedAt, "1970-01-01T00:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(result), /fake-secret/);
});

test("contact lookup deduplicates and bounds suggestions while reporting rejected contacts", async () => {
  const client = createHunterContactsClient({ apiKey: "fake", fetcher: async () => json(payload([
    { value: "bad-secret" }, { value: "alex@example.test" }, { value: "ALEX@example.test" },
    { value: "sam@example.test" }, { value: "third@example.test" },
  ])) });
  const result = await client.findBusinessContacts("example.test", 2);
  assert.deepEqual(result.contacts.map(contact => contact.email), ["alex@example.test", "sam@example.test"]);
  assert.equal(result.rejectedCount, 1); assert.doesNotMatch(JSON.stringify(result), /bad-secret/);
});

test("contact lookup preserves genuine empty results but rejects malformed and wrong-domain responses", async () => {
  for (const body of [payload(), { data: { domain: null, emails: [] } }]) {
    const client = createHunterContactsClient({ apiKey: "fake", fetcher: async () => json(body) });
    assert.deepEqual((await client.findBusinessContacts("example.test", 1)).contacts, []);
  }
  for (const body of [{}, { data: [] }, { data: { domain: "other.test", emails: [] } }, { data: { domain: "example.test", emails: "bad" } }]) {
    const client = createHunterContactsClient({ apiKey: "fake", fetcher: async () => json(body) });
    await assert.rejects(client.findBusinessContacts("example.test", 1), hasCode("INVALID_RESPONSE"));
  }
});

test("contact lookup bounds response size and rejects invalid JSON", async () => {
  for (const body of ["bad-json", "x".repeat(1024 * 1024 + 1)]) {
    const client = createHunterContactsClient({ apiKey: "fake", fetcher: async () => new Response(body) });
    await assert.rejects(client.findBusinessContacts("example.test", 1), hasCode("INVALID_RESPONSE"));
  }
});

test("contact lookup sanitizes credentials, quota and network errors without retries", async () => {
  for (const [status, code] of [[401, "INVALID_KEY"], [403, "RATE_LIMITED"], [429, "LIMIT_REACHED"], [500, "UNAVAILABLE"], [400, "INVALID_QUERY"]] as const) {
    let calls = 0;
    const client = createHunterContactsClient({ apiKey: "fake-secret", fetcher: async () => { calls++; return json({ errors: [{ details: "fake-secret" }] }, status); } });
    await assert.rejects(client.findBusinessContacts("example.test", 1), error => {
      assert.ok(error instanceof HunterError); assert.equal(error.code, code);
      assert.doesNotMatch(error.message, /fake-secret/); return true;
    });
    assert.equal(calls, 1);
  }
  const client = createHunterContactsClient({ apiKey: "fake-secret", fetcher: async () => { throw new Error("network fake-secret"); } });
  await assert.rejects(client.findBusinessContacts("example.test", 1), error => {
    assert.ok(error instanceof HunterError); assert.equal(error.code, "UNAVAILABLE");
    assert.doesNotMatch(error.message, /fake-secret/); return true;
  });
});

test("contact lookup times out even when transport ignores cancellation", async () => {
  let calls = 0;
  const client = createHunterContactsClient({ apiKey: "fake", timeoutMs: 5, fetcher: () => { calls++; return new Promise(() => {}); } });
  await assert.rejects(client.findBusinessContacts("example.test", 1), hasCode("TIMEOUT"));
  assert.equal(calls, 1);
});

test("contact lookup enforces concurrency and per-second/per-minute limits", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  const concurrent = createHunterContactsClient({ apiKey: "fake", fetcher: async () => { calls++; await gate; return json(payload()); } });
  const first = concurrent.findBusinessContacts("example.test", 1);
  const second = concurrent.findBusinessContacts("example.test", 1);
  await assert.rejects(concurrent.findBusinessContacts("example.test", 1), hasCode("RATE_LIMITED"));
  release(); await Promise.all([first, second]); assert.equal(calls, 2);
  let time = 0;
  const limited = createHunterContactsClient({ apiKey: "fake", now: () => time, fetcher: async () => json(payload()) });
  for (let index = 0; index < 4; index++) await limited.findBusinessContacts("example.test", 1);
  await assert.rejects(limited.findBusinessContacts("example.test", 1), hasCode("RATE_LIMITED"));
  for (let index = 4; index < 30; index++) { time += 1001; await limited.findBusinessContacts("example.test", 1); }
  time += 1001;
  await assert.rejects(limited.findBusinessContacts("example.test", 1), hasCode("RATE_LIMITED"));
  time = 60001; await limited.findBusinessContacts("example.test", 1);
});
