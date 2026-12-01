import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { checkEmailVerification } from "../helpers/email-verification-checks.ts";

test("verification ownership, cache, uncertain/pending states, quota, and edit races", async () => {
  const database = await openTestDatabase();
  try { await checkEmailVerification(database); }
  finally { await database.$disconnect(); }
});
