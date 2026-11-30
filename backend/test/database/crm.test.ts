import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { buildApp } from "../../src/app.ts";
import { recordActivity } from "../../src/services/activities.service.ts";
import { openTestDatabase } from "../../src/test-database.ts";

test("CRM HTTP persistence, profile ownership and activity retries", async () => {
  const database = await openTestDatabase();
  const email = `crm-${randomUUID()}@example.test`;
  const owner = await database.user.create({ data: { email, passwordHash: "test-only-unusable-hash" } });
  const token = "b".repeat(64);
  let userId = owner.id;
  const server = buildApp({
    createUser: async () => { throw new Error("Registration not used in this test"); },
    findUser: async () => null, createSession: async () => { throw new Error("Not used"); },
    findSessionUser: async value => value === token ? { id: userId, email } : null,
    deleteSession: async () => false,
  }, () => database).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  async function request(path: string, method = "GET", body?: unknown) {
    return fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  }
  let leadId: string | undefined;
  try {
    assert.equal((await request("/leads?limit=101")).status, 400);
    assert.equal((await request("/leads/not-a-uuid")).status, 404);
    assert.equal((await request("/leads", "POST", { email: "bad" })).status, 400);
    const created = await request("/leads", "POST", { email, contactName: "Synthetic contact" });
    assert.equal(created.status, 201);
    const lead = (await created.json()).lead; leadId = lead.id;
    assert.equal(lead.provider, "manual"); assert.equal(lead.company, null);
    assert.equal((await request("/leads", "POST", { email })).status, 409);
    assert.equal((await request(`/leads/${leadId}`)).status, 200);
    const listing = await request("/leads?limit=1");
    assert.equal(listing.status, 200); assert.equal((await listing.json()).leads.length, 1);
    const updated = await request(`/leads/${leadId}`, "PATCH", { jobTitle: "Director" });
    assert.equal(updated.status, 200); assert.equal((await updated.json()).lead.jobTitle, "Director");
    assert.equal((await request(`/leads/${leadId}`, "PATCH", { provider: "hunter" })).status, 400);
    assert.equal((await request(`/leads/${randomUUID()}`, "PATCH", { jobTitle: "Missing" })).status, 404);
    const input = { leadId: leadId!, type: "manual_note", details: { note: "Synthetic activity" }, idempotencyKey: `test:${randomUUID()}` };
    const first = await recordActivity(database, input);
    assert.equal((await recordActivity(database, input)).id, first.id);
    await assert.rejects(recordActivity(database, { ...input, details: { note: "different" } }), /another activity/);
    assert.equal(await database.activity.count({ where: { idempotencyKey: input.idempotencyKey } }), 1);
    const profileResponse = await request("/business-profiles", "POST", { description: "Synthetic studio", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" });
    assert.equal(profileResponse.status, 201);
    const profile = (await profileResponse.json()).profile;
    assert.equal((await request(`/business-profiles/${profile.id}`)).status, 200);
    userId = randomUUID();
    assert.equal((await request(`/business-profiles/${profile.id}`)).status, 404);
    userId = owner.id;
    assert.equal((await request("/business-profiles", "POST", {})).status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    try {
      if (leadId) await database.lead.delete({ where: { id: leadId } });
      await database.user.delete({ where: { id: owner.id } });
    } finally { await database.$disconnect(); }
  }
});
