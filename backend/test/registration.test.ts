import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { buildApp } from "../src/app.ts";
import type { AuthStore } from "../src/services/auth.service.ts";
import { registrationInput } from "../src/validators/auth.validation.ts";

test("registration validates passwords, normalizes emails and rejects injected ownership", () => {
  assert.deepEqual(registrationInput({ email: " NEW@EXAMPLE.TEST ", password: "A long passphrase 123" }), { email: "new@example.test", password: "A long passphrase 123" });
  for (const body of [{}, { email: "bad", password: "A long passphrase" }, { email: "a@example.test", password: "short" }, { email: "a@example.test", password: "x".repeat(129) }, { email: "a@example.test", password: "A long passphrase", ownerId: "another-user" }]) assert.throws(() => registrationInput(body));
});
test("public registration returns safe fields, handles duplicates, and requires origin", async () => {
  let calls = 0;
  const store: AuthStore = {
    createUser: async (email) => { calls++; if (calls > 1) throw { code: "P2002" }; return { id: "new-user", email }; },
    findUser: async () => null, createSession: async () => { throw new Error("Registration must not create a session"); },
    findSessionUser: async () => null, deleteSession: async () => false,
  };
  const server = buildApp(store).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth/register`;
  const body = { email: " NEW@EXAMPLE.TEST ", password: "A long passphrase 123" };
  const headers = { Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  try {
    assert.equal((await fetch(url, { method: "POST", headers: { ...headers, Origin: "https://evil.example" }, body: JSON.stringify(body) })).status, 403);
    assert.equal((await fetch(url, { method: "POST", headers, body: JSON.stringify({ ...body, password: "short" }) })).status, 400);
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
    assert.equal(response.status, 201); assert.equal(response.headers.get("set-cookie"), null);
    assert.deepEqual(await response.json(), { user: { id: "new-user", email: "new@example.test" } });
    assert.equal((await fetch(url, { method: "POST", headers, body: JSON.stringify(body) })).status, 409);
    for (let i = 0; i < 7; i++) await fetch(url, { method: "POST", headers, body: "{}" });
    assert.equal((await fetch(url, { method: "POST", headers, body: "{}" })).status, 429);
  } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
});
