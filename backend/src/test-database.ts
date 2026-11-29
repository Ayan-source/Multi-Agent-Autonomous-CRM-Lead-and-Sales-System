import { createDatabase } from "./database.ts";
import { loadTestDatabaseUrl } from "./test-database-config.ts";

export async function openTestDatabase() {
  const database = createDatabase(loadTestDatabaseUrl(process.env));
  try {
    const [identity] = await database.$queryRaw<Array<{
      database_name: string;
      user_name: string;
    }>>`SELECT current_database() AS database_name, current_user AS user_name`;
    if (identity?.database_name !== "salesgenie_test" || identity.user_name !== "salesgenie_test") {
      throw new Error("The database identity does not match the isolated test service.");
    }
    return database;
  } catch (error) {
    await database.$disconnect();
    throw error;
  }
}
