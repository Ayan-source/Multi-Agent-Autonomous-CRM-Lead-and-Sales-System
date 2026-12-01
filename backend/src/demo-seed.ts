import { getDatabase } from "./database.ts";
import { normalizeUserEmail } from "./services/users.service.ts";
import { seedDemo, demoProfile, demoLeads } from "./services/demo-seed.service.ts";
let database;
try {
  const args=process.argv.slice(2);if(args.length>1||args.some(arg=>arg!=="--dry-run"))throw new Error("Invalid arguments.");
  if(args.includes("--dry-run")) console.log(JSON.stringify({dryRun:true,profile:demoProfile,leads:demoLeads.length,knowledgeDocuments:2,providerCalls:0,crmWrites:0},null,2));
  else {
    const email=normalizeUserEmail(process.env.DEMO_OWNER_EMAIL??"");
    database=getDatabase();
    const owner=await database.user.findUniqueOrThrow({where:{email},select:{id:true}});
    console.log(JSON.stringify(await seedDemo(database,owner.id),null,2));
  }
} catch {console.error("Demo seed failed. Register an account first; set DEMO_OWNER_EMAIL to that account and check migrations/database. Existing records are not reset and no providers are called.");process.exitCode=1;}
finally {await database?.$disconnect();}
