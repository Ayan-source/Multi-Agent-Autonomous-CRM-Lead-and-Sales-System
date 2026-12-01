import assert from "node:assert/strict";
import { test } from "node:test";
import { createHunterVerificationClient, mapEmailVerification } from "../src/integrations/hunter-verification.ts";
import { HunterError } from "../src/integrations/hunter-discover.ts";
import { emailVerificationRequest } from "../src/validators/email-verification.validation.ts";

const email = "alex@example.test";
const date = new Date("2026-12-01T12:00:00Z");
const body = (extra: Record<string, unknown> = {}) => ({ data: { email, status: "valid", ...extra } });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const hasCode = (code: string) => (error: unknown) => error instanceof HunterError && error.code === code;

test("verification derives email from the saved lead and validates configuration/input before requests", async () => {
  assert.deepEqual(emailVerificationRequest({}), { refresh: false });
  assert.deepEqual(emailVerificationRequest({ refresh: true }), { refresh: true });
  for (const input of [null, { email }, { ownerId: "injected" }, { score: 100 }, { refresh: "true" }]) assert.throws(() => emailVerificationRequest(input));
  let calls = 0;
  const client = createHunterVerificationClient({ apiKey: "fake", fetcher: async () => { calls++; return json(body()); } });
  await assert.rejects(client.verifyBusinessEmail("bad")); assert.equal(calls, 0);
  await assert.rejects(createHunterVerificationClient().verifyBusinessEmail(email), hasCode("NOT_CONFIGURED"));
  for (const timeoutMs of [0, 30001, 1.5]) assert.throws(() => createHunterVerificationClient({ timeoutMs }));
});

test("verification uses header authentication and keeps safe fields and distinct provider/request dates", async () => {
  const client = createHunterVerificationClient({ apiKey: "fake-secret", now: () => date.getTime(), fetcher: async (url, init) => {
    assert.equal(url.origin + url.pathname, "https://api.hunter.io/v2/email-verifier");
    assert.deepEqual([...url.searchParams], [["email", email]]);
    assert.equal(init.method, "GET"); assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("X-API-KEY"), "fake-secret");
    return json({ ...body({ status: "accept_all", score: 70, accept_all: true, smtp_check: true, verification: { date: "2026-11-25" }, api_key: "fake-secret" }), meta: { params: { api_key: "fake-secret" } } });
  } });
  const result = await client.verifyBusinessEmail(" ALEX@EXAMPLE.TEST ");
  assert.equal(result.email, email); assert.equal(result.status, "accept_all"); assert.equal(result.score, 70);
  assert.equal(result.checks.accept_all, true); assert.equal(result.checks.smtp_check, true); assert.equal(result.checks.mx_records, null);
  assert.equal(result.checkedAt, date.toISOString()); assert.equal(result.providerVerifiedAt, "2026-11-25T00:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(result), /fake-secret|api_key|params/);
});

test("verification preserves uncertain and future provider statuses without inventing evidence", async () => {
  for (const status of ["valid", "invalid", "accept_all", "webmail", "disposable", "unknown", "future_status"]) {
    const result = mapEmailVerification(body({ status }), email, date);
    assert.equal(result.status, status); assert.equal(result.providerVerifiedAt, null); assert.equal(result.score, null);
    assert.ok(Object.values(result.checks).every(value => value === null));
  }
});

test("verification handles pending 202 without parsing private payloads or automatic polling", async () => {
  let calls = 0;
  const client = createHunterVerificationClient({ apiKey: "fake", fetcher: async () => { calls++; return new Response("private-details", { status: 202 }); } });
  const result = await client.verifyBusinessEmail(email);
  assert.equal(result.status, "pending"); assert.equal(result.providerVerifiedAt, null); assert.equal(result.score, null);
  assert.equal(calls, 1); assert.doesNotMatch(JSON.stringify(result), /private-details/);
});

test("verification rejects malformed responses, mismatched addresses, invalid scores and dates", () => {
  for (const value of [null, {}, { data: [] }, body({ email: "other@example.test" }), body({ status: "" }), body({ status: {} }), body({ score: 101 }), body({ score: 1.5 }), body({ smtp_check: "yes" }), body({ verification: { date: "2026-02-30" } }), body({ verification: "bad" })]) {
    assert.throws(() => mapEmailVerification(value, email, date), hasCode("INVALID_RESPONSE"));
  }
});

test("verification sanitizes provider/network failures, including SMTP failures, without retries", async () => {
  for (const [status, code] of [[401, "INVALID_KEY"], [403, "RATE_LIMITED"], [429, "LIMIT_REACHED"], [451, "PROCESSING_RESTRICTED"], [222, "UNAVAILABLE"], [500, "UNAVAILABLE"], [400, "INVALID_QUERY"]] as const) {
    let calls = 0;
    const client = createHunterVerificationClient({ apiKey: "fake-secret", fetcher: async () => { calls++; return json({ errors: [{ details: "fake-secret" }] }, status); } });
    await assert.rejects(client.verifyBusinessEmail(email), error => {
      assert.ok(error instanceof HunterError); assert.equal(error.code, code); assert.doesNotMatch(error.message, /fake-secret/); return true;
    });
    assert.equal(calls, 1);
  }
  const client = createHunterVerificationClient({ apiKey: "fake", fetcher: async () => { throw new Error("private-secret"); } });
  await assert.rejects(client.verifyBusinessEmail(email), error => { assert.ok(error instanceof HunterError); assert.doesNotMatch(error.message, /private-secret/); return true; });
});

test("verification bounds response size, JSON parsing and hanging transports/bodies", async () => {
  for (const value of ["bad-json", "x".repeat(65537)]) {
    const client = createHunterVerificationClient({ apiKey: "fake", fetcher: async () => new Response(value) });
    await assert.rejects(client.verifyBusinessEmail(email), hasCode("INVALID_RESPONSE"));
  }
  const hanging = createHunterVerificationClient({ apiKey: "fake", timeoutMs: 5, fetcher: () => new Promise(() => {}) });
  await assert.rejects(hanging.verifyBusinessEmail(email), hasCode("TIMEOUT"));
  const stream = createHunterVerificationClient({ apiKey: "fake", timeoutMs: 5, fetcher: async () => new Response(new ReadableStream({ start() { /* Never sends a body. */ } })) });
  await assert.rejects(stream.verifyBusinessEmail(email), hasCode("TIMEOUT"));
});

test("verification bounds parallel requests and local request rates", async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let calls = 0;
  const concurrent = createHunterVerificationClient({ apiKey: "fake", fetcher: async () => { calls++; await gate; return json(body()); } });
  const first = concurrent.verifyBusinessEmail(email); const second = concurrent.verifyBusinessEmail(email);
  await assert.rejects(concurrent.verifyBusinessEmail(email), hasCode("RATE_LIMITED"));
  release(); await Promise.all([first, second]); assert.equal(calls, 2);
  let clock = 0;
  const client = createHunterVerificationClient({ apiKey: "fake", now: () => clock, fetcher: async () => json(body()) });
  for (let index = 0; index < 4; index++) await client.verifyBusinessEmail(email);
  await assert.rejects(client.verifyBusinessEmail(email), hasCode("RATE_LIMITED"));
  for (let index = 4; index < 30; index++) { clock += 1001; await client.verifyBusinessEmail(email); }
  clock += 1001; await assert.rejects(client.verifyBusinessEmail(email), hasCode("RATE_LIMITED"));
  clock = 60001; await client.verifyBusinessEmail(email);
});
