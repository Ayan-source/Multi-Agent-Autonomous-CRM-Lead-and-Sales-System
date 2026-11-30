import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { checkCompanySearchStorage } from "../helpers/company-search-checks.ts";

test("company search evidence is owned, private, and separate from CRM imports", async () => {
  const database = await openTestDatabase();
  try { await checkCompanySearchStorage(database); }
  finally { await database.$disconnect(); }
});
