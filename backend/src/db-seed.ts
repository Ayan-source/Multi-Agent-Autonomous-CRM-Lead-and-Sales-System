import { getDatabase } from "./database.ts";
import { prepareSyntheticSeed, seedSyntheticData } from "./synthetic-seed.ts";

async function seedDatabase() {
  let database;
  try {
    const args = process.argv.slice(2);
    if (args.some((arg) => arg !== "--dry-run")) {
      throw new Error("Only --dry-run is supported.");
    }
    const batches = prepareSyntheticSeed();
    const rejected = batches.reduce((total, batch) => total + batch.rejected.length, 0);
    if (args.includes("--dry-run")) {
      const companies = batches.filter((batch) => batch.company !== null).length;
      const leads = batches.reduce((total, batch) => total + batch.leads.length, 0);
      console.log(`Synthetic seed dry run: ${companies} companies, ${leads} valid leads, ${rejected} rejected contacts. No writes performed.`);
      return;
    }

    database = getDatabase();
    const summary = await seedSyntheticData(database, batches);
    console.log(`Synthetic seed: ${summary.companiesInserted} companies inserted, ${summary.leadsInserted} leads inserted, ${summary.leadsSkipped} existing leads skipped, ${rejected} contacts rejected.`);
  } catch {
    console.error("Synthetic seed failed. Check the fixtures, DATABASE_URL, and applied migrations. No partial seed was committed.");
    process.exitCode = 1;
  } finally {
    await database?.$disconnect();
  }
}

await seedDatabase();
