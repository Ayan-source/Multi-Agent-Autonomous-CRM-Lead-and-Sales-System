import { getDatabase } from "./database.ts";

async function checkDatabase() {
  let database;
  try {
    database = getDatabase();
    const result = await database.$queryRaw<Array<{ ok: number }>>`SELECT 1::integer AS ok`;
    if (result[0]?.ok !== 1) {
      throw new Error("Unexpected database response.");
    }
    console.log("Database connection OK.");
  } catch {
    console.error(
      "Database check failed. Check DATABASE_URL in backend/.env and ensure Docker PostgreSQL is running on the configured port.",
    );
    process.exitCode = 1;
  } finally {
    await database?.$disconnect();
  }
}

await checkDatabase();
