import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { createHunterClient } from "../../src/integrations/hunter-discover.ts";
import { createCompanySearchService } from "../../src/services/company-search.service.ts";

export async function checkCompanySearchStorage(database: PrismaClient) {
  const email = `search-owner-${randomUUID()}@example.test`;
  const domain = `search-${randomUUID()}.example.test`;
  let calls = 0;
  const options = { now: () => new Date("2034-03-04T12:00:00.000Z"), limits: { monthly: 100, daily: 100, userDaily: 100 } };
  try {
    const user = await database.user.create({ data: { email, passwordHash: "unusable-fixture-hash" } });
    const client = createHunterClient({ apiKey: "fake-key-never-stored", now: () => options.now().getTime(), fetcher: async () => {
      calls++;
      return new Response(JSON.stringify({ data: [{ domain, organization: "Synthetic company" }], meta: { params: { api_key: "fake-key-never-stored" } } }));
    } });
    const service = createCompanySearchService(() => database, () => client, options);
    const criteria = { query: "Synthetic retail companies" };
    const result = await service.searchCompanies(user.id, criteria, 1);
    assert.equal(calls, 1); assert.equal(result.companies[0].domain, domain);
    const stored = await database.companySearch.findUniqueOrThrow({ where: { id: result.id } });
    assert.equal(stored.ownerId, user.id); assert.equal(stored.provider, "hunter");
    assert.deepEqual(stored.criteria, criteria);
    assert.ok(!JSON.stringify(stored).includes("fake-key-never-stored"));
    assert.equal(await database.lead.count({ where: { ownerId: user.id } }), 0);
    assert.equal(await database.company.count({ where: { domain } }), 0);
    await assert.rejects(service.searchCompanies(randomUUID(), criteria, 1));
    assert.equal(calls, 1);
    const failing = createCompanySearchService(() => database, () => createHunterClient({ apiKey: "fake", fetcher: async () => new Response(null, { status: 503 }) }), options);
    await assert.rejects(failing.searchCompanies(user.id, { query: "Different synthetic failing query" }, 1));
    assert.equal(await database.companySearch.count({ where: { ownerId: user.id } }), 1);
    await database.user.delete({ where: { id: user.id } });
    assert.equal(await database.companySearch.count({ where: { id: result.id } }), 0);
  } finally { await database.user.deleteMany({ where: { email } }); }
}
