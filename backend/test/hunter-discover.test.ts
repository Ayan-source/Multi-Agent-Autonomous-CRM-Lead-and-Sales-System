import assert from "node:assert/strict";
import { test } from "node:test";
import { createHunterClient, HunterError, savedDiscovery } from "../src/integrations/hunter-discover.ts";
import { companySearchInput } from "../src/validators/company-search.validation.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
test("all 100 free Discover companies survive the live response and saved-result mapping", async () => {
  const data = Array.from({ length: 100 }, (_, index) => ({ domain: `company-${index}.example.test`, organization: `Company ${index}` }));
  const client = createHunterClient({ apiKey: "mock", fetcher: async (_url, options) => {
    assert.equal(JSON.parse(String(options.body)).limit, 100);
    return json({ data });
  } });
  const live = await client.searchCompanies({ query: "Retail companies" }, 100);
  assert.equal(live.companies.length, 100);
  assert.deepEqual(savedDiscovery(live).companies, live.companies);
  assert.equal(savedDiscovery(live).companies[99].domain, data[99].domain);
});
test("Hunter company search validates criteria and never requests without a key", async () => {
  let calls = 0;
  const client = createHunterClient({ fetcher: async () => { calls++; return json({ data: [] }); } });
  await assert.rejects(client.searchCompanies({ query: "Retail companies" }, 1), (error: unknown) => error instanceof HunterError && error.code === "NOT_CONFIGURED");
  assert.equal(calls, 0);
  for (const value of [{}, { countries: ["Pakistan"] }, { headcounts: ["1-50"] }, { query: "Retail", apiKey: "injected" }]) assert.throws(() => companySearchInput(value, 1));
  assert.throws(() => companySearchInput({ query: "Retail" }, 101));
});
test("Hunter Discover uses a fixed endpoint, header auth, bounded filters and safe evidence", async () => {
  const client = createHunterClient({ apiKey: "fake-secret", now: () => 0, fetcher: async (url, options) => {
    assert.equal(url.href, "https://api.hunter.io/v2/discover");
    assert.equal(url.search, ""); assert.equal(options.method, "POST"); assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).get("X-API-KEY"), "fake-secret");
    assert.deepEqual(JSON.parse(String(options.body)), { industry: { include: ["Retail"] }, headquarters_location: { include: [{ country: "PK" }] }, headcount: ["1-10", "11-50"], limit: 2 });
    return json({ data: [
      { domain: " DEMO.EXAMPLE.TEST ", organization: "Demo" },
      { domain: "demo.example.test", organization: "Duplicate" },
      { domain: "other.example.test" },
    ], meta: { params: { api_key: "fake-secret" }, filters: { industry: { include: ["Retail"], api_key: "fake-secret" }, api_key: "fake-secret" } } });
  } });
  const result = await client.searchCompanies({ industries: ["Retail"], countries: ["PK"], headcounts: ["1-10", "11-50"] }, 2);
  assert.equal(result.companies.length, 2); assert.equal(result.companies[0].domain, "demo.example.test");
  assert.equal(result.companies[1].name, null); assert.equal(result.companies[0].industry, null);
  assert.equal(result.companies[0].country, null); assert.equal(result.companies[0].headcount, null);
  assert.equal(result.retrievedAt, "1970-01-01T00:00:00.000Z");
  assert.ok(!JSON.stringify(result).includes("fake-secret"));
  assert.deepEqual(result.appliedFilters, { industry: { include: ["Retail"] } });
});
test("Hunter mapping handles empty results and caps returned suggestions", async () => {
  const empty = createHunterClient({ apiKey: "fake", fetcher: async () => json({ data: [] }) });
  assert.deepEqual((await empty.searchCompanies({ query: "Retail companies" }, 1)).companies, []);
  const populated = createHunterClient({ apiKey: "fake", fetcher: async () => json({ data: [{ domain: "one.example.test" }, { domain: "two.example.test" }] }) });
  assert.equal((await populated.searchCompanies({ query: "Retail companies" }, 1)).companies.length, 1);
});
test("Hunter rejects malformed or oversized provider results", async () => {
  for (const body of [{ data: {} }, { data: [{ domain: "https://bad.example.test/path" }] }, { data: [{ domain: "127.0.0.1" }] }, { data: [{ domain: "demo.example.test", organization: {} }] }]) {
    const client = createHunterClient({ apiKey: "fake", fetcher: async () => json(body) });
    await assert.rejects(client.searchCompanies({ query: "Retail" }, 1), error => error instanceof HunterError && error.code === "INVALID_RESPONSE");
  }
  for (const text of ["not-json", "x".repeat(1024 * 1024 + 1)]) {
    const client = createHunterClient({ apiKey: "fake", fetcher: async () => new Response(text) });
    await assert.rejects(client.searchCompanies({ query: "Retail" }, 1), error => error instanceof HunterError && error.code === "INVALID_RESPONSE");
  }
});
test("Hunter errors distinguish credentials, access, limits and provider failure without raw details", async () => {
  const cases = [[401, "INVALID_KEY"], [429, "LIMIT_REACHED"], [500, "UNAVAILABLE"], [400, "INVALID_QUERY"], [403, "ACCESS_DENIED"]] as const;
  for (const [status, code] of cases) {
    const client = createHunterClient({ apiKey: "fake-secret", fetcher: async () => json({ errors: [{ id: "no_discover_access", details: "fake-secret" }] }, status) });
    await assert.rejects(client.searchCompanies({ query: "Retail" }, 1), (error: unknown) => {
      assert.ok(error instanceof HunterError); assert.equal(error.code, code); assert.ok(!error.message.includes("fake-secret")); return true;
    });
  }
});
test("Hunter bounds timeout and per-second requests without automatic retries", async () => {
  const hanging = createHunterClient({ apiKey: "fake", timeoutMs: 5, fetcher: () => new Promise(() => {}) });
  await assert.rejects(hanging.searchCompanies({ query: "Retail" }, 1), error => error instanceof HunterError && error.code === "TIMEOUT");
  let calls = 0; let time = 0;
  const client = createHunterClient({ apiKey: "fake", now: () => time, fetcher: async () => { calls++; return json({ data: [] }); } });
  for (let i = 0; i < 4; i++) await client.searchCompanies({ query: "Retail" }, 1);
  await assert.rejects(client.searchCompanies({ query: "Retail" }, 1), error => error instanceof HunterError && error.code === "RATE_LIMITED");
  assert.equal(calls, 4); time = 1001;
  await client.searchCompanies({ query: "Retail" }, 1); assert.equal(calls, 5);
});
