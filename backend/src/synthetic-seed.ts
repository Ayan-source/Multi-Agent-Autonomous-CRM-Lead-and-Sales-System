import type { PrismaClient } from "./generated/prisma/client.ts";
import { hunterDemoResponses } from "./fixtures/hunter-demo.ts";
import { mapHunterDomainSearchResponse } from "./integrations/hunter-mapping.ts";

export function prepareSyntheticSeed() {
  return hunterDemoResponses.map((payload) => {
    const result = mapHunterDomainSearchResponse(payload);
    if (!result.ok) throw new Error("Invalid synthetic fixture response.");
    return result;
  });
}

export async function seedSyntheticData(
  database: PrismaClient,
  batches = prepareSyntheticSeed(),
) {
  return database.$transaction(async (tx) => {
    let companiesInserted = 0;
    let leadsInserted = 0;
    let leadsSkipped = 0;
    for (const batch of batches) {
      if (!batch.company) continue;
      const company = {
        ...batch.company,
        provider: "synthetic",
        sourceEvidence: { ...batch.company.sourceEvidence, synthetic: true },
      };
      companiesInserted += (await tx.company.createMany({
        data: [company],
        skipDuplicates: true,
      })).count;
      const storedCompany = await tx.company.findUniqueOrThrow({
        where: { domain: company.domain },
      });
      if (storedCompany.provider !== "synthetic") {
        throw new Error("Synthetic company conflicts with an existing provider record.");
      }
      const result = await tx.lead.createMany({
        data: batch.leads.map((lead) => ({
          ...lead,
          companyId: storedCompany.id,
          provider: "synthetic",
          sourceEvidence: { ...lead.sourceEvidence, synthetic: true },
        })),
        skipDuplicates: true,
      });
      leadsInserted += result.count;
      leadsSkipped += batch.leads.length - result.count;
    }
    return { companiesInserted, leadsInserted, leadsSkipped };
  }, { timeout: 15000 });
}
