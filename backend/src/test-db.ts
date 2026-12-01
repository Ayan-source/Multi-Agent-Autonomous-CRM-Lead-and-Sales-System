import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { openTestDatabase } from "./test-database.ts";

// This command runs after compilation, from dist/src.
const backendRoot = fileURLToPath(new URL("../../", import.meta.url));
const prismaCli = fileURLToPath(new URL("../../node_modules/prisma/build/index.js", import.meta.url));
const integrationDirectory = fileURLToPath(new URL("../test/database/", import.meta.url));
const integrationTests = readdirSync(integrationDirectory)
  .filter((file) => file.endsWith(".test.js"))
  .map((file) => fileURLToPath(new URL(`../test/database/${file}`, import.meta.url)));

function run(args: string[], timeout = 60000) {
  const result = spawnSync(process.execPath, args, {
    cwd: backendRoot,
    env: process.env,
    stdio: "inherit",
    timeout,
  });
  if (result.error || result.status !== 0) {
    throw new Error("Database integration step failed.");
  }
}

try {
  // Verify the target before applying migrations or running fixture writes.
  const database = await openTestDatabase();
  await database.$disconnect();
  const migrate = [prismaCli, "migrate", "deploy", "--config", "prisma7.test.config.ts"];
  run(migrate);
  run(migrate);
  if (integrationTests.length === 0) throw new Error("No database integration tests were found.");
  // Full graph/restart and password tests need more time on slower machines.
  run(["--test", ...integrationTests], 180000);
} catch {
  console.error("Database tests stopped. Check the isolated test URL, db-test service, and migrations.");
  process.exitCode = 1;
}
