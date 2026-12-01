import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { buildApp } from "../../src/app.ts";

test("candidate routes isolate owners, paginate, and preserve unknown/excluded evidence", async () => {
  const database = await openTestDatabase(); const suffix = randomUUID();
  const emails = [`candidate-${suffix}@example.test`, `candidate-other-${suffix}@example.test`];
  const domain = `candidate-${suffix}.example.test`; let actor = "";
  const token = "1".repeat(64);
  const store = { createUser: async () => { throw new Error("Not used"); }, findUser: async () => null, createSession: async () => { throw new Error("Not used"); }, deleteSession: async () => false, findSessionUser: async (value: unknown) => value === token ? { id: actor, email: emails[0] } : null };
  const server = buildApp(store, () => database).listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const request = (path: string) => fetch(base + path, { headers: { Cookie: `salesgenie_session=${token}` } });
  try {
    const owner = await database.user.create({ data: { email: emails[0], passwordHash: "unusable" } });
    const other = await database.user.create({ data: { email: emails[1], passwordHash: "unusable" } }); actor = owner.id;
    const profile = await database.businessProfile.create({ data: { ownerId: owner.id, description: "Synthetic product", targetIndustries: ["Retail", "Software"], regions: ["Pakistan"], companySize: "1-50" } });
    const content = { targetIndustries: ["Retail"], regions: ["Pakistan"], companySize: "1-50", jobRoles: ["Owner"], rationale: "Synthetic facts", unknowns: ["Intent unknown"] };
    const icp = await database.icp.create({ data: { profileId: profile.id, content, promptVersion: "test", modelVersion: "test" } });
    const company = await database.company.create({ data: { domain, provider: "synthetic", industry: "Retail", country: "Pakistan", headcount: "11-50" } });
    const a = await database.lead.create({ data: { ownerId: owner.id, email: `matched@${domain}`, provider: "synthetic", companyId: company.id, jobTitle: "Owner", createdAt: new Date("2044-01-03") } });
    const b = await database.lead.create({ data: { ownerId: owner.id, email: `unknown@${domain}`, provider: "hunter", jobTitle: "Owner", createdAt: new Date("2044-01-02") } });
    const c = await database.lead.create({ data: { ownerId: owner.id, email: `excluded@${domain}`, provider: "manual", companyId: company.id, country: "France", jobTitle: "Owner", createdAt: new Date("2044-01-01") } });
    await database.lead.create({ data: { ownerId: other.id, email: `private@${domain}`, provider: "manual" } });
    const path = `/icps/${icp.id}/candidates`;
    assert.equal((await fetch(base + path)).status, 401);
    for (const query of ["?limit=101", "?offset=-1", "?ownerId=injected"]) assert.equal((await request(path + query)).status, 400);
    const result = await (await request(path)).json(); assert.equal(result.candidates.length, 3);
    const matched = result.candidates.find((item: { lead: { id: string } }) => item.lead.id === a.id);
    assert.equal(matched.matching.status, "matched"); assert.equal(matched.scoring.score, 100); assert.equal(matched.requiresReview, false);
    const unknown = result.candidates.find((item: { lead: { id: string } }) => item.lead.id === b.id);
    assert.equal(unknown.matching.status, "uncertain"); assert.equal(unknown.scoring.score, 20); assert.equal(unknown.scoring.possibleScore, 100);
    assert.equal(unknown.scoring.factors[0].value, null); assert.equal(unknown.sources.industry, "Unknown");
    const excluded = result.candidates.find((item: { lead: { id: string } }) => item.lead.id === c.id);
    assert.equal(excluded.scoring.score, 75); assert.equal(excluded.matching.status, "excluded"); assert.equal(excluded.requiresReview, true);
    const page = await (await request(path + "?limit=1")).json(); assert.equal(page.candidates[0].lead.id, a.id); assert.equal(page.nextOffset, 1);
    const end = await (await request(path + "?limit=1&offset=2")).json(); assert.equal(end.candidates[0].lead.id, c.id); assert.equal(end.nextOffset, null);
    const second = await database.icp.create({ data: { profileId: profile.id, content: { ...content, targetIndustries: ["Software"] }, promptVersion: "test", modelVersion: "test" } });
    assert.equal((await (await request(`/icps/${second.id}/candidates`)).json()).candidates[0].matching.status, "excluded");
    assert.equal((await request(`/icps/${randomUUID()}/candidates`)).status, 404);
    actor = other.id; assert.equal((await request(path)).status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await database.user.deleteMany({ where: { email: { in: emails } } }); await database.company.deleteMany({ where: { domain } }); await database.$disconnect();
  }
});
