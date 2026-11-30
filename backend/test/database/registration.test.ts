import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { buildApp } from "../../src/app.ts";
import { createDatabaseAuthStore } from "../../src/services/auth.service.ts";
import { verifyPassword } from "../../src/services/passwords.service.ts";
import { openTestDatabase } from "../../src/test-database.ts";

test("registration persists accounts and isolates each user's leads", async () => {
  const database = await openTestDatabase();
  const emails = [`signup-a-${randomUUID()}@example.test`, `signup-b-${randomUUID()}@example.test`];
  const password = "Synthetic signup passphrase 123!";
  const server = buildApp(createDatabaseAuthStore(() => database), () => database).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  async function request(path: string, method = "GET", body?: unknown, cookie = "") {
    return fetch(base + path, { method, headers: { ...headers, Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
  }
  try {
    const cookies: string[] = [];
    for (const email of emails) {
      const registered = await request("/auth/register", "POST", { email, password });
      assert.equal(registered.status, 201);
      const user = (await registered.json()).user;
      assert.equal("passwordHash" in user, false);
      const stored = await database.user.findUniqueOrThrow({ where: { email } });
      assert.notEqual(stored.passwordHash, password); assert.equal(await verifyPassword(password, stored.passwordHash), true);
      const login = await request("/auth/login", "POST", { email, password });
      assert.equal(login.status, 200); cookies.push(login.headers.get("set-cookie")!.split(";")[0]);
    }
    assert.equal((await request("/auth/register", "POST", { email: emails[0].toUpperCase(), password })).status, 409);
    const sharedEmail = `contact-${randomUUID()}@example.test`;
    const created = await request("/leads", "POST", { email: sharedEmail }, cookies[0]);
    assert.equal(created.status, 201); const lead = (await created.json()).lead;
    assert.equal((await request(`/leads/${lead.id}`, "GET", undefined, cookies[1])).status, 404);
    assert.equal((await request(`/leads/${lead.id}`, "PATCH", { jobTitle: "Forbidden" }, cookies[1])).status, 404);
    const otherList = await request("/leads", "GET", undefined, cookies[1]);
    assert.deepEqual((await otherList.json()).leads, []);
    assert.equal((await request("/leads", "POST", { email: sharedEmail }, cookies[1])).status, 201);
    assert.equal((await request("/leads", "POST", { email: sharedEmail }, cookies[0])).status, 409);
    assert.equal((await request("/leads", "POST", { email: "injected@example.test", ownerId: randomUUID() }, cookies[0])).status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    try { await database.user.deleteMany({ where: { email: { in: emails } } }); }
    finally { await database.$disconnect(); }
  }
});
