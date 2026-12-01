import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { buildApp } from "../../src/app.ts";
import { createHunterVerificationClient } from "../../src/integrations/hunter-verification.ts";
import { createEmailVerificationService, VerificationConflictError } from "../../src/services/email-verification.service.ts";
import { SearchBudgetError } from "../../src/services/discovery-budget.service.ts";

export async function checkEmailVerification(database: PrismaClient) {
  const suffix = randomUUID(); const domain = `verify-${suffix}.example.test`;
  const emails = [`owner@${domain}`, `other@${domain}`];
  let actor = ""; let clock = Date.parse("2043-01-01T12:00:00Z"); let calls = 0;
  let mode = "valid"; let gate: Promise<void> | null = null; let entered: (() => void) | null = null;
  const provider = createHunterVerificationClient({ apiKey: "fake-only", now: () => clock, fetcher: async url => {
    calls++; const currentMode = mode; const wait = gate; entered?.(); if (wait) await wait;
    if (currentMode === "failure") return new Response("private-details", { status: 500 });
    if (currentMode === "pending") return new Response("private-details", { status: 202 });
    return new Response(JSON.stringify({ data: { email: url.searchParams.get("email"), status: currentMode, score: 65,
      accept_all: currentMode === "accept_all", verification: { date: "2026-11-25" }, api_key: "fake-only",
    }, meta: { params: { api_key: "fake-only" } } }));
  } });
  const now = () => new Date(clock);
  const options = { now, limits: { monthly: 100, daily: 100, userDaily: 100 } };
  const token = "f".repeat(64);
  const store = {
    createUser: async () => { throw new Error("Not used"); }, findUser: async () => null,
    createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false,
    findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null,
  };
  const server = buildApp(store, () => database, undefined, undefined, undefined, undefined, undefined, () => provider, options).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable-fixture" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable-fixture" } });
    const email = `alex@${domain}`;
    const lead = await database.lead.create({ data: { ownerId: owner.id, email, provider: "hunter", confidence: 88, sourceEvidence: { endpoint: "domain-search" } } });
    const otherLead = await database.lead.create({ data: { ownerId: other.id, email, provider: "manual" } });
    const path = `/leads/${lead.id}/verification`; actor = owner.id;
    assert.equal((await fetch(base + path)).status, 401);
    assert.equal((await (await request(path)).json()).verification, null); assert.equal(calls, 0);
    assert.equal((await request(path, "POST", { email: "injected@example.test" })).status, 400);
    const firstResponse = await request(path, "POST", {}); assert.equal(firstResponse.status, 200);
    const first = (await firstResponse.json()).verification;
    assert.equal(first.source, "live"); assert.equal(first.status, "valid"); assert.equal(first.score, 65); assert.equal(calls, 1);
    assert.equal(Date.parse(first.expiresAt) - clock, 7 * 86400000);
    assert.equal(first.providerVerifiedAt, "2026-11-25T00:00:00.000Z"); assert.equal(first.checkedAt, now().toISOString());
    assert.doesNotMatch(JSON.stringify(first), /fake-only|api_key|params/);
    const stored = await database.lead.findUniqueOrThrow({ where: { id: lead.id } });
    assert.equal(stored.verificationStatus, "valid"); assert.equal(stored.verifiedAt?.toISOString(), first.providerVerifiedAt);
    assert.equal(stored.confidence, 88); assert.deepEqual(stored.sourceEvidence, { endpoint: "domain-search" });
    const cached = (await (await request(path, "POST", {})).json()).verification;
    assert.equal(cached.source, "cached"); assert.equal(cached.id, first.id); assert.equal(calls, 1);
    assert.equal((await (await request(path)).json()).verification.source, "saved"); assert.equal(calls, 1);
    assert.equal((await (await request("/email-verifications/budget")).json()).budget.userDailyUsed, 1);
    assert.equal((await (await request("/contact-searches/budget")).json()).budget.userDailyUsed, 0);
    actor = other.id;
    assert.equal((await request(path)).status, 404); assert.equal((await request(path, "POST", {})).status, 404); assert.equal(calls, 1);
    assert.equal((await (await request(`/leads/${otherLead.id}/verification`)).json()).verification, null);
    clock += 1001;
    const otherResult = (await (await request(`/leads/${otherLead.id}/verification`, "POST", {})).json()).verification;
    assert.notEqual(otherResult.id, first.id); assert.equal(otherResult.source, "live"); assert.equal(calls, 2);
    actor = owner.id; clock += 1001; mode = "unknown";
    const unknown = (await (await request(path, "POST", { refresh: true })).json()).verification;
    assert.equal(unknown.status, "unknown"); assert.equal(Date.parse(unknown.expiresAt) - clock, 3600000); assert.equal(calls, 3);
    // An expired newer uncertain result must not fall back to an older still-fresh "valid" cache.
    clock += 3600001; mode = "pending";
    const pendingResponse = await request(path, "POST", {}); assert.equal(pendingResponse.status, 202);
    const waiting = (await pendingResponse.json()).verification;
    assert.equal(waiting.source, "live"); assert.equal(waiting.status, "pending"); assert.equal(Date.parse(waiting.expiresAt) - clock, 60000);
    assert.equal((await database.lead.findUniqueOrThrow({ where: { id: lead.id } })).verificationStatus, "unknown"); assert.equal(calls, 4);
    assert.equal((await (await request(path, "POST", { refresh: true })).json()).verification.source, "cached"); assert.equal(calls, 4);
    clock += 60001; mode = "accept_all";
    const catchAll = (await (await request(path, "POST", {})).json()).verification;
    assert.equal(catchAll.status, "accept_all"); assert.equal(catchAll.checks.accept_all, true); assert.equal(calls, 5);
    mode = "failure"; clock += 1001;
    const failure = await request(path, "POST", { refresh: true }); assert.equal(failure.status, 503);
    assert.doesNotMatch(JSON.stringify(await failure.json()), /private-details/);
    assert.equal((await (await request(path)).json()).verification.id, catchAll.id);
    assert.equal((await database.lead.findUniqueOrThrow({ where: { id: lead.id } })).verificationStatus, "accept_all"); assert.equal(calls, 6);
    const offline = createEmailVerificationService(() => database, () => { throw new Error("Missing credentials"); }, options);
    assert.equal((await offline.verify(owner.id, lead.id)).source, "cached");
    const beforeMissing = await database.hunterToolUsage.count({ where: { ownerId: owner.id, kind: "verification" } });
    await assert.rejects(offline.verify(owner.id, lead.id, true));
    assert.equal(await database.hunterToolUsage.count({ where: { ownerId: owner.id, kind: "verification" } }), beforeMissing);
    const capped = createEmailVerificationService(() => database, () => provider, { now, limits: { monthly: 1, daily: 1, userDaily: 1 } });
    assert.equal((await capped.verify(owner.id, lead.id)).source, "cached");
    await assert.rejects(capped.verify(owner.id, lead.id, true), error => error instanceof SearchBudgetError); assert.equal(calls, 6);
    const service = createEmailVerificationService(() => database, () => provider, options);
    mode = "valid"; clock += 1001;
    const pair = await Promise.all([service.verify(owner.id, lead.id, true), service.verify(owner.id, lead.id, true)]);
    assert.equal(pair[0].id, pair[1].id); assert.equal(calls, 7);
    // Hold the transport while editing the lead; the old response must not write a snapshot or status.
    clock += 1001;
    let release!: () => void;
    gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const snapshotCount = await database.emailVerification.count({ where: { leadId: lead.id } });
    const delayed = request(path, "POST", { refresh: true }); await started;
    const editedEmail = `edited@${domain}`;
    assert.equal((await request(`/leads/${lead.id}`, "PATCH", { email: editedEmail })).status, 200);
    release(); const conflict = await delayed; gate = null; entered = null;
    assert.equal(conflict.status, 409); assert.equal((await conflict.json()).error.code, "LEAD_CHANGED");
    const edited = await database.lead.findUniqueOrThrow({ where: { id: lead.id } });
    assert.equal(edited.email, editedEmail); assert.equal(edited.verificationStatus, null); assert.equal(edited.verifiedAt, null);
    assert.equal(await database.emailVerification.count({ where: { leadId: lead.id } }), snapshotCount);
    assert.equal((await (await request(path)).json()).verification, null);
    clock += 1001;
    const afterEdit = (await (await request(path, "POST", {})).json()).verification;
    assert.equal(afterEdit.email, editedEmail); assert.equal(afterEdit.source, "live");
    // Changing away and back is also detected using updatedAt, even though the final email matches.
    clock += 1001; gate = new Promise<void>(resolve => { release = resolve; });
    const startedAgain = new Promise<void>(resolve => { entered = resolve; });
    const late = service.verify(owner.id, lead.id, true); const rejectedLate = assert.rejects(late, error => error instanceof VerificationConflictError); await startedAgain;
    const version = await database.lead.findUniqueOrThrow({ where: { id: lead.id } });
    await database.lead.update({ where: { id: lead.id }, data: { email: `temporary@${domain}`, updatedAt: new Date(version.updatedAt.getTime() + 1000) } });
    await database.lead.update({ where: { id: lead.id }, data: { email: editedEmail, updatedAt: new Date(version.updatedAt.getTime() + 2000), verificationStatus: null, verifiedAt: null } });
    release(); await rejectedLate; gate = null; entered = null;
    assert.equal((await database.lead.findUniqueOrThrow({ where: { id: lead.id } })).verificationStatus, null);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } });
  }
}
