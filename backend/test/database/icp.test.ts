import { test } from "node:test";
import { openTestDatabase } from "../../src/test-database.ts";
import { checkIcpHttp } from "../helpers/icp-checks.ts";

test("ICP versions, selection, ownership, failures and concurrent requests", async () => {
  const database = await openTestDatabase();
  try { await checkIcpHttp(database); }
  finally { await database.$disconnect(); }
});
