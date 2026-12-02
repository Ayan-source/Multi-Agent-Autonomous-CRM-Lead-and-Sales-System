import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import type { HunterClient } from "../../src/integrations/hunter-discover.ts";
import { HunterError } from "../../src/integrations/hunter-discover.ts";
import { buildApp } from "../../src/app.ts";
import { createCompanySearchService } from "../../src/services/company-search.service.ts";

export async function checkCompanyResearch(database: PrismaClient) {
  const emails = [`research-a-${randomUUID()}@example.test`, `research-b-${randomUUID()}@example.test`];
  let clock = Date.parse("2036-04-12T12:00:00.000Z");
  let actor = ""; let calls = 0; let fail = false; let empty = false;
  const domains = Array.from({ length: 100 }, (_, i) => i + 1).map(index => `research-${randomUUID()}-${index}.example.test`);
  const provider: HunterClient = { async searchCompanies(_criteria, limit) {
    calls++;
    if (fail) throw new HunterError("UNAVAILABLE", "Synthetic provider failure.");
    return { companies: empty ? [] : domains.slice(0, limit).map(domain => ({
      provider: "hunter" as const, domain, name: "Synthetic company", industry: null, country: null, headcount: null,
      sourceEvidence: { endpoint: "discover" as const, domain, organization: "Synthetic company" },
    })), retrievedAt: new Date(clock).toISOString(), appliedFilters: { industry: { include: ["Retail"] } }, provenance: "live" };
  } };
  const now = () => new Date(clock);
  const options = { now };
  const token = "d".repeat(64);
  const store = {
    createUser: async () => { throw new Error("Not used"); }, findUser: async () => null,
    createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false,
    findSessionUser: async (value: unknown) => value === token ? { id: actor, email: "fixture@example.test" } : null,
  };
  const server = buildApp(store, () => database, undefined, () => provider, options).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const headers = { Cookie: `salesgenie_session=${token}`, Origin: "http://127.0.0.1:5173", "Content-Type": "application/json" };
  const request = (path: string, method = "GET", body?: unknown) => fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const facts = { description: "Synthetic inventory tool", targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50" };
  const content = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Supplied targets.", unknowns: ["Buying intent unknown."] };
  async function profile(ownerId: string) {
    const row = await database.businessProfile.create({ data: { ...facts, ownerId } });
    const icp = await database.icp.create({ data: { profileId: row.id, content, modelVersion: "test", promptVersion: "test" } });
    await database.businessProfile.update({ where: { id: row.id }, data: { selectedIcpId: icp.id } });
    return { ...row, selectedIcpId: icp.id };
  }
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable-fixture-hash" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable-fixture-hash" } });
    const a = await profile(owner.id); const b = await profile(other.id); actor = owner.id;
    assert.equal((await fetch(base + "/company-searches", { method: "POST", headers: { "Content-Type": "application/json", Origin: headers.Origin }, body: JSON.stringify({ profileId: a.id }) })).status, 401);
    assert.deepEqual(await (await request(`/company-searches?profileId=${a.id}`)).json(), { search: null });
    assert.equal(calls, 0);
    assert.equal((await request("/company-searches", "POST", { profileId: a.id, limit: 101 })).status, 400);
    const live = await request("/company-searches", "POST", { profileId: a.id, limit: 3 });
    assert.equal(live.status, 201); const first = (await live.json()).search;
    assert.equal(first.source, "live"); assert.equal(first.companies.length, 3); assert.equal(calls, 1);
    const cached = await request("/company-searches", "POST", { profileId: a.id, limit: 1 });
    const smaller = (await cached.json()).search;
    assert.equal(cached.status, 200); assert.equal(smaller.source, "cached"); assert.equal(smaller.id, first.id); assert.equal(smaller.companies.length, 1); assert.equal(calls, 1);
    const history = (await (await request(`/company-searches?profileId=${a.id}`)).json()).search;
    assert.equal(history.id, first.id); assert.equal(history.source, "saved"); assert.equal(calls, 1);
    const chosen = domains[0];
    const saved = await request(`/company-searches/${first.id}/companies`, "POST", { domain: chosen });
    assert.equal(saved.status, 200); const prospect = (await saved.json()).company;
    const repeated = await request(`/company-searches/${first.id}/companies`, "POST", { domain: chosen });
    assert.equal((await repeated.json()).company.id, prospect.id);
    assert.equal(await database.prospect.count({ where: { ownerId: owner.id } }), 1);
    assert.equal(await database.lead.count({ where: { ownerId: owner.id } }), 0);
    assert.equal((await request(`/company-searches/${first.id}/companies`, "POST", { domain: "not-in-results.example.test" })).status, 400);
    actor = other.id;
    assert.equal((await request(`/company-searches/${first.id}`)).status, 404);
    assert.equal((await request(`/company-searches/${first.id}/companies`, "POST", { domain: chosen })).status, 404);
    assert.equal((await request(`/company-searches?profileId=${a.id}`)).status, 404);
    assert.deepEqual((await (await request("/prospects")).json()).companies, []);
    const otherSearch = await request("/company-searches", "POST", { profileId: b.id, limit: 3 });
    assert.equal(otherSearch.status, 201); const otherResult = (await otherSearch.json()).search;
    assert.notEqual(otherResult.id, first.id); assert.equal(calls, 2);
    const otherSaved = await request(`/company-searches/${otherResult.id}/companies`, "POST", { domain: chosen });
    assert.notEqual((await otherSaved.json()).company.id, prospect.id);
    actor = owner.id;
    clock += 1001;
    const refreshed = await request("/company-searches", "POST", { profileId: a.id, limit: 3, refresh: true });
    assert.equal(refreshed.status, 201); const refreshedResult = (await refreshed.json()).search;
    assert.notEqual(refreshedResult.id, first.id); assert.equal(refreshedResult.companies[0].prospectId, prospect.id); assert.equal(calls, 3);
    fail = true;
    clock += 1001;
    assert.equal((await request("/company-searches", "POST", { profileId: a.id, refresh: true })).status, 503);
    assert.equal((await (await request(`/company-searches?profileId=${a.id}`)).json()).search.id, refreshedResult.id);
    fail = false;
    const secondIcp = await database.icp.create({ data: { profileId: a.id, content, modelVersion: "test-v2", promptVersion: "test" } });
    await database.businessProfile.update({ where: { id: a.id }, data: { selectedIcpId: secondIcp.id } });
    assert.equal((await (await request(`/company-searches?profileId=${a.id}`)).json()).search, null);
    await database.businessProfile.update({ where: { id: a.id }, data: { selectedIcpId: a.selectedIcpId } });
    clock += 86400001;
    const expired = await request("/company-searches", "POST", { profileId: a.id });
    assert.equal(expired.status, 201); assert.equal(calls, 5);
    empty = true;
    clock += 1001;
    const noMatches = await request("/company-searches", "POST", { profileId: a.id, refresh: true });
    const negative = (await noMatches.json()).search;
    assert.equal(negative.companies.length, 0);
    assert.equal(Date.parse(negative.expiresAt) - clock, 3600000);
    const negativeCached = await request("/company-searches", "POST", { profileId: a.id });
    assert.equal((await negativeCached.json()).search.source, "cached"); assert.equal(calls, 6);
    empty = false;
    const service = createCompanySearchService(() => database, () => provider, options);
    const before = calls;
    const pair = await Promise.all([
      service.searchCompanies(owner.id, { query: "Concurrent synthetic query" }, 3),
      service.searchCompanies(owner.id, { query: "Concurrent synthetic query" }, 3),
    ]);
    assert.equal(pair[0].id, pair[1].id); assert.equal(calls, before + 1);
    const offline = createCompanySearchService(() => database, () => { throw new HunterError("NOT_CONFIGURED", "Synthetic missing key"); }, options);
    assert.equal((await offline.searchForProfile(owner.id, a.id, 3)).source, "cached");
    const beforeMissing = await database.discoveryUsage.count({ where: { ownerId: owner.id } });
    await assert.rejects(offline.searchForProfile(owner.id, a.id, 3, true));
    assert.equal(await database.discoveryUsage.count({ where: { ownerId: owner.id } }), beforeMissing);
    clock += 1001; // Make the refreshed search strictly newer than the cached empty result.
    const full = await service.searchForProfile(owner.id, a.id, 100, true);
    assert.equal(full.companies.length, 100);
    const cachedFull = await service.searchForProfile(owner.id, a.id, 100);
    assert.equal(cachedFull.source, "cached");
    assert.equal(cachedFull.companies.length, 100);
    const fullSaved = await service.latestForProfile(owner.id, a.id);
    assert.equal(fullSaved?.companies.length, 100);
    assert.equal((await service.saveReviewed(owner.id, full.id, domains[99])).domain, domains[99]);
    assert.deepEqual(await service.budget(owner.id), { free: true, maximumCompanies: 100 });
    const beforeBulkCalls=calls;
    const beforeBulkCount=await database.prospect.count({where:{ownerId:owner.id}});
    const bulk=await request(`/company-searches/${full.id}/companies/bulk`,"POST",{});
    assert.equal(bulk.status,200);
    const allSaved=await bulk.json();
    assert.equal(allSaved.savedCount,100-beforeBulkCount);
    assert.equal(allSaved.companies.length,100);assert.equal(calls,beforeBulkCalls);
    const again=await (await request(`/company-searches/${full.id}/companies/bulk`,"POST",{})).json();
    assert.equal(again.savedCount,0);assert.equal(again.alreadySavedCount,100);
    assert.equal((await request(`/company-searches/${full.id}/companies/bulk`,"POST",{ownerId:other.id})).status,400);
    actor=other.id;
    assert.equal((await request(`/company-searches/${full.id}/companies/bulk`,"POST",{})).status,404);
    actor=owner.id;
    assert.equal(await database.lead.count({where:{ownerId:owner.id}}),0);


  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } });
  }
}
