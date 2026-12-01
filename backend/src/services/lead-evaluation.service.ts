import { createHash } from "node:crypto";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { parseIcp } from "./ai/icp.ts";
import { candidateFacts } from "./candidates.service.ts";
import { matchLead, scoreLead, SCORE_VERSION } from "./scoring.service.ts";

export async function loadLeadEvaluation(database: SearchDatabase, ownerId: string, leadId: string, icpId: string) {
  const lead = isUuid(leadId) ? await database.lead.findFirst({ where: { id: leadId, ownerId }, include: { company: true } }) : null;
  const row = isUuid(icpId) ? await database.icp.findFirst({ where: { id: icpId, profile: { ownerId } }, include: { profile: true } }) : null;
  if (!lead || !row) throw new CompanySearchNotFoundError("Lead or ICP not found.");
  const icp = parseIcp(JSON.stringify(row.content), row.profile);
  const { facts, sources } = candidateFacts(lead);
  const scoring = scoreLead(facts, icp); const matching = matchLead(facts, icp);
  const fingerprint = createHash("sha256").update(JSON.stringify({ version: SCORE_VERSION, leadId, icpId,
    leadUpdatedAt: lead.updatedAt, companyUpdatedAt: lead.company?.updatedAt ?? null,
    profileUpdatedAt: row.profile.updatedAt, icp, facts, sources,
  })).digest("hex");
  return { lead, icpRow: row, icp, facts, sources, scoring, matching, fingerprint };
}
export type LeadEvaluation = Awaited<ReturnType<typeof loadLeadEvaluation>>;
