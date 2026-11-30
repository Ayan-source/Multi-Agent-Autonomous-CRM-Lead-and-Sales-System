import { getDatabase } from "./database.ts";
import { normalizeUserEmail, seedManager } from "./services/users.service.ts";

let database;
try {
  const email = normalizeUserEmail(process.env.MANAGER_EMAIL ?? "");
  database = getDatabase();
  await seedManager(database, email, process.env.MANAGER_PASSWORD ?? "");
  console.log("Manager account ready. Existing passwords are unchanged.");
} catch (error) {
  // Only print known validation messages, never raw database errors or credentials.
  if (error instanceof Error && error.message === "Password must contain between 12 and 128 characters.") {
    console.error("Manager seed failed: MANAGER_PASSWORD must contain between 12 and 128 characters. Update backend/.env and run auth:seed again.");
  } else if (error instanceof Error && error.message === "A valid user email is required.") {
    console.error("Manager seed failed: set a valid MANAGER_EMAIL in backend/.env.");
  } else {
    console.error("Manager seed failed. Check DATABASE_URL, database availability, and applied migrations.");
  }
  process.exitCode = 1;
} finally { await database?.$disconnect(); }
