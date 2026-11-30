import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { reserveDiscovery, SearchBudgetError } from "../../src/services/discovery-budget.service.ts";

test("concurrent discovery reservations cannot exceed the shared allowance", async () => {
  const database = await openTestDatabase();
  const emails = [1, 2, 3].map(index => `budget-${randomUUID()}-${index}@example.test`);
  try {
    const owners = await Promise.all(emails.map(email => database.user.create({ data: { email, passwordHash: "unusable-fixture-hash" } })));
    const now = new Date("2038-06-12T12:00:00.000Z");
    const results = await Promise.allSettled(owners.map(owner => reserveDiscovery(database, owner.id, now, { monthly: 2, daily: 2, userDaily: 1 })));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 2);
    const rejected = results.filter(result => result.status === "rejected");
    assert.equal(rejected.length, 1);
    assert.ok(rejected[0].status === "rejected" && rejected[0].reason instanceof SearchBudgetError);
  } finally {
    try { await database.user.deleteMany({ where: { email: { in: emails } } }); }
    finally { await database.$disconnect(); }
  }
});
