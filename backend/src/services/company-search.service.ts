import type { PrismaClient } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { getHunterClient, type HunterClient } from "../integrations/hunter-discover.ts";
import { companySearchInput } from "../validators/company-search.validation.ts";
import { InputError, isUuid } from "../validators/crm.validation.ts";

export function createCompanySearchService(database: () => PrismaClient = getDatabase, client: () => HunterClient = getHunterClient) {
  return {
    async searchCompanies(ownerId: string, input: unknown, limit: number) {
      const criteria = companySearchInput(input, limit);
      if (!isUuid(ownerId)) throw new InputError({ owner: "An authenticated user is required." });
      const owner = await database().user.findUnique({ where: { id: ownerId }, select: { id: true } });
      if (!owner) throw new InputError({ owner: "An authenticated user is required." });
      const result = await client().searchCompanies(criteria, limit);
      // Search evidence is separate from reviewed Company/Lead CRM records.
      const stored = await database().companySearch.create({ data: {
        ownerId, provider: "hunter", criteria: JSON.parse(JSON.stringify(criteria)),
        evidence: JSON.parse(JSON.stringify(result)), retrievedAt: new Date(result.retrievedAt),
      }, select: { id: true } });
      return { id: stored.id, ...result };
    },
  };
}
