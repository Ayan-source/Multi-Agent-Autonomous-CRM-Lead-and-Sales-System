import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTestDatabaseUrl } from "../src/test-database-config.ts";

const testUrl = "postgresql://salesgenie_test:secret@127.0.0.1:5434/salesgenie_test";
const developmentUrl = "postgresql://salesgenie:secret@127.0.0.1:5433/salesgenie";

test("accepts the explicit isolated database without falling back to development settings", () => {
  assert.equal(loadTestDatabaseUrl({ TEST_DATABASE_URL: testUrl, DATABASE_URL: developmentUrl }), testUrl);
  assert.throws(() => loadTestDatabaseUrl({ DATABASE_URL: developmentUrl }), /TEST_DATABASE_URL is required/);
});

test("rejects development, remote, unexpected-user, and redirected database URLs without exposing secrets", () => {
  const invalid = [
    "",
    "invalid-secret",
    developmentUrl,
    testUrl.replace("127.0.0.1", "remote.example"),
    testUrl.replace(":5434", ":5433"),
    testUrl.replace("/salesgenie_test", "/salesgenie"),
    testUrl.replace("salesgenie_test:secret", "postgres:secret"),
    testUrl + "?options=-csearch_path%3Dother",
    testUrl + "?schema=other",
    testUrl + "#other",
  ];
  for (const url of invalid) {
    assert.throws(() => loadTestDatabaseUrl({ TEST_DATABASE_URL: url }), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, /secret/);
      return true;
    });
  }
});

test("rejects a test target also configured as the development database", () => {
  for (const databaseUrl of [
    testUrl,
    testUrl.replace("127.0.0.1", "localhost"),
    testUrl.replace("/salesgenie_test", "/%73alesgenie_test"),
  ]) {
    assert.throws(() => loadTestDatabaseUrl({
      TEST_DATABASE_URL: testUrl,
      DATABASE_URL: databaseUrl,
    }), /must be different/);
  }
});
