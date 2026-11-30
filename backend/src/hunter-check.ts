import "./env.ts";
import { getDatabase } from "./database.ts";
import { HunterError } from "./integrations/hunter-discover.ts";
import { createCompanySearchService } from "./services/company-search.service.ts";
import { SearchBudgetError } from "./services/discovery-budget.service.ts";
import { isUuid } from "./validators/crm.validation.ts";

let database;
try {
  if (!process.env.HUNTER_API_KEY?.trim()) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env.");
  const profileId = process.env.HUNTER_CHECK_PROFILE_ID?.trim();
  if (!profileId || !isUuid(profileId)) throw new HunterError("INVALID_PROFILE", "Set HUNTER_CHECK_PROFILE_ID to a saved business profile ID from its page URL.");
  database = getDatabase();
  const profile = await database.businessProfile.findUnique({ where: { id: profileId } });
  if (!profile?.selectedIcpId) throw new HunterError("INVALID_PROFILE", "Open the saved profile and select an ICP before running hunter:check.");
  // This explicit developer check always requests live data; ordinary UI searches reuse cache.
  const result = await createCompanySearchService().searchForProfile(profile.ownerId, profile.id, 1, true);
  console.log(`Hunter live check succeeded: ${result.companies.length} company suggestion(s). Search evidence saved as ${result.id}. No CRM companies or leads were imported.`);
} catch (error) {
  if (error instanceof HunterError) console.error(`Hunter check failed [${error.code}]: ${error.message}`);
  else if (error instanceof SearchBudgetError) console.error(`Hunter check stopped: ${error.message}`);
  else console.error("Hunter check failed. Check the database connection, applied migrations, and selected ICP. No raw provider details or credentials are logged.");
  process.exitCode = 1;
} finally { await database?.$disconnect(); }
