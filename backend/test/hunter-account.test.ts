import assert from "node:assert/strict";
import { test } from "node:test";
import { checkHunterAccount } from "../src/integrations/hunter-account.ts";

test("account check reports authentication and only whitelisted balance fields", async () => {
  const status = await checkHunterAccount("fake-secret", async (url, init) => {
    assert.equal(url, "https://api.hunter.io/v2/account");
    assert.equal(new Headers(init.headers).get("X-API-KEY"), "fake-secret");
    return new Response(JSON.stringify({ data: { email: "private@example.test", first_name: "Private", api_key: "fake-secret", requests: { credits: { remaining: 49.5 }, searches: { remaining: 49 }, verifications: { remaining: 99 } } } }));
  });
  assert.deepEqual(status, { httpStatus: 200, authenticated: true, returnedAccountData: true, creditsRemaining: 49.5 });
  assert.ok(!JSON.stringify(status).includes("private")); assert.ok(!JSON.stringify(status).includes("fake-secret"));
});
test("account check reports rejected credentials without printing raw errors", async () => {
  const status = await checkHunterAccount("fake", async () => new Response("raw secret", { status: 401 }));
  assert.deepEqual(status, { httpStatus: 401, authenticated: false, returnedAccountData: false });
  await assert.rejects(checkHunterAccount(undefined, async () => { throw new Error("Must not call"); }), /Set HUNTER_API_KEY/);
});
test("account check hides network errors and handles split legacy quotas", async () => {
  await assert.rejects(checkHunterAccount("fake", async () => { throw new Error("secret header"); }), /Could not reach Hunter/);
  const status = await checkHunterAccount("fake", async () => new Response(JSON.stringify({ data: { requests: { searches: { remaining: 10 }, verifications: { remaining: 5 } } } })));
  assert.equal(status.searchesRemaining, 10); assert.equal(status.verificationsRemaining, 5);
});
