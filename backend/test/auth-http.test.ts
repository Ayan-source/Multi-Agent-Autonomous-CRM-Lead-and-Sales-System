import assert from "node:assert/strict";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { buildApp } from "../src/app.ts";
import { hashPassword } from "../src/services/passwords.service.ts";
import type { AuthStore } from "../src/services/auth.service.ts";

test("authentication HTTP flow and protection", async () => {
  const user = { id: "manager", email: "manager@example.test" };
  const password = "Example password 123!";
  const passwordHash = await hashPassword(password);
  const token = "a".repeat(64);
  let active = false;
  const store: AuthStore = {
    createUser: async () => { throw new Error("Registration not used in this test"); },
    findUser: async (email) => email.trim().toLowerCase() === user.email ? { ...user, passwordHash } : null,
    createSession: async () => { active = true; return { token, expiresAt: new Date(Date.now() + 3600000) }; },
    findSessionUser: async (value) => active && value === token ? user : null,
    deleteSession: async () => { const previous = active; active = false; return previous; },
  };
  const server = buildApp(store).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { "Content-Type": "application/json", Origin: "http://127.0.0.1:5173" };
  const login = (body: unknown, originHeaders = headers) => fetch(`${base}/api/auth/login`, {
    method: "POST", headers: originHeaders, body: JSON.stringify(body),
  });
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/api/leads`)).status, 401);
    assert.equal((await fetch(`${base}/api/auth/me`)).status, 401);
    assert.equal((await login({})).status, 400);
    assert.equal((await login({ email: user.email, password }, { ...headers, Origin: "https://evil.example" })).status, 403);
    assert.equal((await login({ email: user.email, password: "wrong" })).status, 401);
    const response = await login({ email: user.email, password });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { user });
    const cookie = response.headers.get("set-cookie")!;
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    const authenticated = { Cookie: cookie.split(";")[0] };
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: authenticated })).status, 200);
    // The session guard applies to future CRM routes as well.
    assert.equal((await fetch(`${base}/api/future-crm-route`, { headers: authenticated })).status, 404);
    assert.equal((await fetch(`${base}/api/leads`, { method: "POST", headers: authenticated })).status, 403);
    const logout = await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { ...headers, ...authenticated } });
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get("set-cookie")!, /Expires=Thu, 01 Jan 1970/i);
    assert.equal((await fetch(`${base}/api/auth/me`, { headers: authenticated })).status, 401);
    active = false; // Expired or externally revoked session returned by the repository.
    assert.equal((await fetch(`${base}/api/leads`, { headers: authenticated })).status, 401);
    for (let i = 0; i < 7; i++) await login({});
    assert.equal((await login({})).status, 429);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
