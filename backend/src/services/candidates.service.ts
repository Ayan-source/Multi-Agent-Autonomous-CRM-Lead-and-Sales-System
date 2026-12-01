import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { parseIcp } from "./ai/icp.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { matchLead, scoreLead, SCORE_THRESHOLDS, SCORE_VERSION, SCORE_WEIGHTS, type LeadFacts } from "./scoring.service.ts";

type StoredLead = { industry: string | null; country: string | null; jobTitle: string | null; company: { industry: string | null; country: string | null; headcount: string | null } | null };
export function candidateFacts(lead: StoredLead) {
  const present = (value: string | null | undefined) => value?.trim() || null;
  const industry = present(lead.industry) ?? present(lead.company?.industry);
  const country = present(lead.country) ?? present(lead.company?.country);
  const companySize = present(lead.company?.headcount);
  const jobTitle = present(lead.jobTitle);
  const facts: LeadFacts = { industry, country, companySize, jobTitle };
  const sources = {
    industry: industry ? present(lead.industry) ? "CRM lead field" : "Stored company field" : "Unknown",
    country: country ? present(lead.country) ? "CRM lead field" : "Stored company field" : "Unknown",
    companySize: companySize ? "Stored company field" : "Unknown",
    jobTitle: jobTitle ? "CRM lead field" : "Unknown",
  };
  return { facts, sources };
}
export function createCandidatesService(database: () => PrismaClient = getDatabase) {
  return {
    async list(ownerId: string, icpId: string, take: number, skip: number) {
      const row = isUuid(icpId) ? await database().icp.findFirst({ where: { id: icpId, profile: { ownerId } }, include: { profile: true } }) : null;
      if (!row) throw new CompanySearchNotFoundError("ICP not found.");
      const icp = parseIcp(JSON.stringify(row.content), row.profile);
      const leads = await database().lead.findMany({ where: { ownerId }, take: take + 1, skip,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: {
          id: true, email: true, contactName: true, industry: true, country: true, jobTitle: true, provider: true,
          verificationStatus: true, retrievedAt: true, updatedAt: true,
          company: { select: { name: true, domain: true, industry: true, country: true, headcount: true } },
        },
      });
      const candidates = leads.slice(0, take).map(lead => {
        const { facts, sources } = candidateFacts(lead);
        const matching = matchLead(facts, icp); const scoring = scoreLead(facts, icp);
        return { lead, matching, scoring, sources, requiresReview: scoring.uncertain || matching.status !== "matched" };
      });
      return {
        icp: { id: row.id, profileId: row.profileId, content: icp },
        candidates, nextOffset: leads.length > take ? skip + take : null,
        pageSummary: {
          matched: candidates.filter(candidate => candidate.matching.status === "matched").length,
          uncertain: candidates.filter(candidate => candidate.matching.status === "uncertain").length,
          excluded: candidates.filter(candidate => candidate.matching.status === "excluded").length,
        },
        policy: { version: SCORE_VERSION, weights: SCORE_WEIGHTS, thresholds: SCORE_THRESHOLDS,
          note: "Industry, region and role use exact case/whitespace-normalized matching; no country aliases, geographic inference or role synonyms. Numeric company-size ranges use containment. Missing evidence is never filled from search criteria or the ICP. This is a read-only comparison of your saved leads, including clearly labeled manual/synthetic records; it does not qualify or approve outreach.",
        },
      };
    },
  };
}
