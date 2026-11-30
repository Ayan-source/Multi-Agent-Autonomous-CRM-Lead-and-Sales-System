import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { prepareSyntheticSeed, seedSyntheticData } from "../../src/synthetic-seed.ts";

test("isolated PostgreSQL migrations and synthetic CRM records", async (t) => {
  const database = await openTestDatabase();
  const domains = prepareSyntheticSeed().flatMap((batch) =>
    batch.company ? [batch.company.domain] : []);
  const rollbackDomain = `rollback-${randomUUID()}.example.test`;

  async function cleanFixtures() {
    await database.$transaction(async (tx) => {
      const companies = await tx.company.findMany({
        where: { provider: "synthetic", domain: { in: [...domains, rollbackDomain] } },
        select: { id: true },
      });
      const companyIds = companies.map((company) => company.id);
      await tx.lead.deleteMany({
        where: { provider: "synthetic", companyId: { in: companyIds } },
      });
      await tx.company.deleteMany({ where: { id: { in: companyIds } } });
    });
  }

  try {
    await cleanFixtures();
    await t.test("pgvector is available in the test database image", async () => {
      const extensions = await database.$queryRaw<Array<{ name: string }>>
        `SELECT name FROM pg_available_extensions WHERE name = 'vector'`;
      assert.equal(extensions[0]?.name, "vector");
    });

    await t.test("seeds once and skips all existing records on a rerun", async () => {
      assert.deepEqual(await seedSyntheticData(database), {
        companiesInserted: 2, leadsInserted: 3, leadsSkipped: 0,
      });
      assert.deepEqual(await seedSyntheticData(database), {
        companiesInserted: 0, leadsInserted: 0, leadsSkipped: 3,
      });
      const lead = await database.lead.findFirstOrThrow({
        where: { ownerId: null, email: "contact@demo-software.example.test" },
        include: { company: true },
      });
      assert.equal(lead.provider, "synthetic");
      assert.equal(lead.company?.domain, "demo-software.example.test");
      assert.equal(lead.contactName, null);
      assert.equal(lead.jobTitle, null);
      assert.equal(lead.industry, null);
      assert.equal(lead.country, null);
      assert.equal(lead.verificationStatus, null);
    });

    await t.test("rejects a duplicate normalized email", async () => {
      await assert.rejects(database.lead.create({
        data: { provider: "synthetic", email: "contact@demo-software.example.test" },
      }), (error: unknown) => {
        assert.ok(typeof error === "object" && error !== null && "code" in error);
        assert.equal(error.code, "P2002");
        return true;
      });
    });

    await t.test("database constraints reject unnormalized email", async () => {
      await assert.rejects(database.lead.create({
        data: { provider: "synthetic", email: " INVALID@EXAMPLE.TEST " },
      }));
      assert.equal(await database.lead.count({
        where: { email: " INVALID@EXAMPLE.TEST " },
      }), 0);
    });

    await t.test("rolls back all seed writes when a provider conflict occurs", async () => {
      const batches = prepareSyntheticSeed();
      const conflictDomain = domains[1];
      await database.company.update({
        where: { domain: conflictDomain },
        data: { provider: "hunter" },
      });
      const firstCompany = batches[0].company!;
      batches[0] = {
        ...batches[0],
        company: { ...firstCompany, domain: rollbackDomain },
        leads: [],
      };
      try {
        await assert.rejects(seedSyntheticData(database, batches), /conflicts/);
        assert.equal(await database.company.count({
          where: { domain: rollbackDomain },
        }), 0);
      } finally {
        await database.company.update({
          where: { domain: conflictDomain },
          data: { provider: "synthetic" },
        });
      }
    });
  } finally {
    try {
      await cleanFixtures();
      assert.equal(await database.company.count({
        where: { provider: "synthetic", domain: { in: [...domains, rollbackDomain] } },
      }), 0);
    } finally {
      await database.$disconnect();
    }
  }
});
