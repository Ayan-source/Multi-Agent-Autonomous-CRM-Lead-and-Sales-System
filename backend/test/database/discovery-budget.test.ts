import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { createCompanySearchService } from "../../src/services/company-search.service.ts";

test("free discovery continues after historical daily and monthly attempts", async () => {
  const database = await openTestDatabase();
  const email = `free-discovery-${randomUUID()}@example.test`;
  try {
    const owner = await database.user.create({ data: { email, passwordHash: "unusable" } });
    await database.discoveryUsage.createMany({ data: Array.from({ length: 25 }, () => ({ ownerId: owner.id, status: "succeeded" })) });
    let calls = 0;
    const service = createCompanySearchService(() => database, () => ({ searchCompanies: async () => {
      calls++;
      return { companies: [], appliedFilters: null, retrievedAt: new Date().toISOString(), provenance: "live" };
    } }));
    const result = await service.searchCompanies(owner.id, { query: "Synthetic free discovery" }, 100);
    assert.equal(result.source, "live");
    assert.equal(calls, 1);
    assert.deepEqual(await service.budget(owner.id), { free: true, maximumCompanies: 100 });
    assert.equal(await database.discoveryUsage.count({ where: { ownerId: owner.id } }), 26);
  } finally {
    try { await database.user.deleteMany({ where: { email } }); }
    finally { await database.$disconnect(); }
  }
});
