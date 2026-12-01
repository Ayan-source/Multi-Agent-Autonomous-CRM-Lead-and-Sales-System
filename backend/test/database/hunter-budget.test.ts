import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { reserveHunterTool } from "../../src/services/hunter-budget.service.ts";
import { SearchBudgetError } from "../../src/services/discovery-budget.service.ts";

test("parallel contact reservations cannot exceed the shared application cap", async () => {
  const database = await openTestDatabase();
  const suffix = randomUUID();
  const emails = [0, 1].map(index => `tool-budget-${index}-${suffix}@example.test`);
  try {
    const users = await Promise.all(emails.map(email => database.user.create({ data: { email, passwordHash: "unusable-test" } })));
    const now = new Date("2042-01-01T12:00:00Z");
    const limits = { monthly: 1, daily: 1, userDaily: 1 };
    const results = await Promise.allSettled(users.map(user => reserveHunterTool(database, user.id, "contacts", now, limits)));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(results.filter(result => result.status === "rejected" && result.reason instanceof SearchBudgetError).length, 1);
  } finally {
    await database.user.deleteMany({ where: { email: { in: emails } } });
    await database.$disconnect();
  }
});
