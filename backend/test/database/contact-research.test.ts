import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { checkContactResearch } from "../helpers/contact-research-checks.ts";

test("contact routes preserve ownership, cache, reviewed imports and quota", async () => {
  const database = await openTestDatabase();
  try { await checkContactResearch(database); }
  finally { await database.$disconnect(); }
});
