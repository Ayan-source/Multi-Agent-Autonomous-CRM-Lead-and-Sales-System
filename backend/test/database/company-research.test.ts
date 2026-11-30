import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { checkCompanyResearch } from "../helpers/company-research-checks.ts";
test("company research routes, cache reuse, reviewed saving, ownership and allowance", async () => {
  const database = await openTestDatabase();
  try { await checkCompanyResearch(database); }
  finally { await database.$disconnect(); }
});
