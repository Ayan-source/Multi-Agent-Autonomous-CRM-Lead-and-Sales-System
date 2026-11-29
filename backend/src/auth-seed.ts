import { getDatabase } from "./database.ts";
import { normalizeUserEmail, seedManager } from "./auth/users.ts";

let database;
try {
  const email = normalizeUserEmail(process.env.MANAGER_EMAIL ?? "");
  database = getDatabase();
  await seedManager(database, email, process.env.MANAGER_PASSWORD ?? "");
  console.log("Manager account ready. Existing passwords are unchanged.");
} catch {
  console.error("Manager seed failed. Check MANAGER_EMAIL, MANAGER_PASSWORD (12-128 characters), database connection, and migrations.");
  process.exitCode = 1;
} finally { await database?.$disconnect(); }
