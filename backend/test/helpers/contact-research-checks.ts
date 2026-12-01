import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { buildApp } from "../../src/app.ts";
import { createHunterContactsClient } from "../../src/integrations/hunter-contacts.ts";
import { createContactSearchService } from "../../src/services/contact-search.service.ts";
import { hunterToolBudget, reserveHunterTool } from "../../src/services/hunter-budget.service.ts";
import { SearchBudgetError } from "../../src/services/discovery-budget.service.ts";

export async function checkContactResearch(database: PrismaClient) {
  const suffix = randomUUID();
  const emails = [`contacts-${suffix}@example.test`, `contacts-other-${suffix}@example.test`];
  const domain = `contacts-${suffix}.example.test`;
  let actor = "";
  let clock = Date.parse("2040-01-03T12:00:00Z");
  let calls = 0; let fail = false; let empty = false;
  const provider = createHunterContactsClient({ apiKey: "fake-only", now: () => clock, fetcher: async (url, init) => {
    calls++;
    assert.equal(new Headers(init.headers).get("X-API-KEY"), "fake-only");
    assert.equal(url.searchParams.get("domain"), domain);
    if (fail) return new Response("private-details", { status: 500 });
    return new Response(JSON.stringify({ data: { domain, emails: empty ? [] : [
      { value: `alex@${domain}`, first_name: "Alex", confidence: 80, position: "Director", verification: { status: "accept_all", date: "2026-01-01" }, sources: [{ uri: `https://${domain}/team` }] },
      { value: `manual@${domain}` },
    ] } }));
  } });
  const options = { now: () => new Date(clock), limits: { monthly: 100, daily: 100, userDaily: 100 } };
  const token = "e".repeat(64);
  const store = {
    createUser: async () => { throw new Error("Not used"); }, findUser: async () => null,
    createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false,
    findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null,
  };
  const server = buildApp(store, () => database, undefined, undefined, undefined, () => provider, options).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable-fixture" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable-fixture" } });
    actor = owner.id;
    const company = await database.prospect.create({ data: { ownerId: owner.id, domain, sourceEvidence: {}, retrievedAt: new Date(clock) } });
    const path = `/prospects/${company.id}/contacts`;
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await request(`/prospects/${company.id}`)).status, 200);
    assert.equal((await (await request(path)).json()).search, null); assert.equal(calls, 0);
    assert.equal((await request(path, "POST", { domain: "injected.test" })).status, 400);
    const liveResponse = await request(path, "POST", { limit: 3 });
    assert.equal(liveResponse.status, 201);
    const first = (await liveResponse.json()).search;
    assert.equal(first.source, "live"); assert.equal(first.contacts.length, 2); assert.equal(calls, 1);
    assert.equal(first.contacts[0].verificationStatus, "accept_all");
    assert.equal(first.contacts[0].sourceEvidence.sources[0].uri, `https://${domain}/team`);
    assert.equal(await database.lead.count({ where: { ownerId: owner.id } }), 0);
    const cached = (await (await request(path, "POST", { limit: 1 })).json()).search;
    assert.equal(cached.source, "cached"); assert.equal(cached.id, first.id); assert.equal(cached.contacts.length, 1); assert.equal(calls, 1);
    const usage = (await (await request("/contact-searches/budget")).json()).budget;
    assert.equal(usage.userDailyUsed, 1);
    const email = `alex@${domain}`;
    const imported = await request(`/contact-searches/${first.id}/leads`, "POST", { email });
    assert.equal(imported.status, 200); const lead = (await imported.json()).lead;
    assert.equal((await (await request(`/contact-searches/${first.id}/leads`, "POST", { email })).json()).lead.id, lead.id);
    assert.equal(await database.lead.count({ where: { ownerId: owner.id } }), 1);
    const stored = await database.lead.findUniqueOrThrow({ where: { id: lead.id } });
    assert.equal(stored.provider, "hunter"); assert.equal(stored.confidence, 80); assert.equal(stored.verificationStatus, "accept_all");
    const manual = await database.lead.create({ data: { ownerId: owner.id, email: `manual@${domain}`, provider: "manual", contactName: "Keep my edits" } });
    assert.equal((await (await request(`/contact-searches/${first.id}/leads`, "POST", { email: manual.email })).json()).lead.id, manual.id);
    assert.equal((await database.lead.findUniqueOrThrow({ where: { id: manual.id } })).contactName, "Keep my edits");
    const saved = (await (await request(path)).json()).search;
    assert.equal(saved.source, "saved"); assert.equal(saved.contacts[0].leadId, lead.id); assert.equal(calls, 1);
    assert.equal((await request(`/contact-searches/${first.id}/leads`, "POST", { email: `missing@${domain}` })).status, 400);
    actor = other.id;
    assert.equal((await request(`/prospects/${company.id}`)).status, 404);
    assert.equal((await request(path)).status, 404);
    assert.equal((await request(path, "POST", {})).status, 404);
    assert.equal((await request(`/contact-searches/${first.id}/leads`, "POST", { email })).status, 404); assert.equal(calls, 1);
    actor = owner.id;
    fail = true; clock += 1001;
    assert.equal((await request(path, "POST", { refresh: true })).status, 503);
    assert.equal((await (await request(path)).json()).search.id, first.id); assert.equal(calls, 2);
    const failed = await database.hunterToolUsage.count({ where: { ownerId: owner.id, kind: "contacts", status: "failed" } }); assert.equal(failed, 1);
    fail = false; clock += 86400001;
    const expired = await request(path, "POST", {}); assert.equal(expired.status, 201); assert.equal(calls, 3);
    empty = true; clock += 1001;
    const negative = (await (await request(path, "POST", { refresh: true })).json()).search;
    assert.equal(negative.contacts.length, 0); assert.equal(Date.parse(negative.expiresAt) - clock, 3600000);
    assert.equal((await (await request(path, "POST", {})).json()).search.source, "cached"); assert.equal(calls, 4);
    const service = createContactSearchService(() => database, () => provider, options);
    empty = false; clock += 1001;
    const pair = await Promise.all([service.lookup(owner.id, company.id, 3, true), service.lookup(owner.id, company.id, 3, true)]);
    assert.equal(pair[0].id, pair[1].id); assert.equal(calls, 5);
    const capped = createContactSearchService(() => database, () => provider, { ...options, limits: { monthly: 1, daily: 1, userDaily: 1 } });
    assert.equal((await capped.lookup(owner.id, company.id, 3)).source, "cached");
    await assert.rejects(capped.lookup(owner.id, company.id, 3, true), error => error instanceof SearchBudgetError); assert.equal(calls, 5);
    const offline = createContactSearchService(() => database, () => { throw new Error("Missing credentials"); }, options);
    assert.equal((await offline.lookup(owner.id, company.id, 1)).source, "cached");
    const before = await database.hunterToolUsage.count({ where: { ownerId: owner.id } });
    await assert.rejects(offline.lookup(owner.id, company.id, 3, true));
    assert.equal(await database.hunterToolUsage.count({ where: { ownerId: owner.id } }), before);
    const capTime = new Date("2041-01-01T12:00:00Z");
    await reserveHunterTool(database, owner.id, "contacts", capTime, { monthly: 2, daily: 2, userDaily: 1 });
    await assert.rejects(reserveHunterTool(database, owner.id, "contacts", capTime, { monthly: 2, daily: 2, userDaily: 1 }), error => error instanceof SearchBudgetError);
    await reserveHunterTool(database, other.id, "contacts", capTime, { monthly: 2, daily: 2, userDaily: 1 });
    await assert.rejects(reserveHunterTool(database, other.id, "contacts", capTime, { monthly: 2, daily: 2, userDaily: 10 }), error => error instanceof SearchBudgetError);
    assert.equal((await hunterToolBudget(database, owner.id, "verification", capTime, options.limits)).monthlyUsed, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } });
    await database.company.deleteMany({ where: { domain } });
  }
}
