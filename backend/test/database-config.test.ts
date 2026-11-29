import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDatabaseUrl } from "../src/database-config.ts";

test("requires an explicit PostgreSQL URL without exposing credentials in errors", () => {
  const valid = "postgresql://salesgenie:example@127.0.0.1:5433/salesgenie";
  assert.equal(loadDatabaseUrl({ DATABASE_URL: valid }), valid);
  const invalidValues = [
    undefined,
    "",
    "secret-password",
    "https://user:secret@localhost/db",
    "postgresql://localhost/db",
    "postgresql://user:secret@localhost/",
  ];
  for (const value of invalidValues) {
    assert.throws(() => loadDatabaseUrl({ DATABASE_URL: value }), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /DATABASE_URL/);
      assert.doesNotMatch(error.message, /secret/);
      return true;
    });
  }
});
