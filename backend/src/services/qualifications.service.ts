import type { Prisma, Qualification } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { isUuid, InputError } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { inTransaction } from "./hunter-budget.service.ts";
import { loadLeadEvaluation, type LeadEvaluation } from "./lead-evaluation.service.ts";

export class QualificationConflictError extends Error {}
export const qualificationInclude = {
  reviewItem: true, lead: { select: { id: true, email: true, contactName: true } },
  icp: { select: { id: true, profileId: true, profile: { select: { description: true } } } },
} as const;
export type QualificationRecord = Prisma.QualificationGetPayload<{ include: typeof qualificationInclude }>;

export function qualificationGate(row: Pick<Qualification, "matchStatus" | "uncertain">, reviewStatus: string | undefined, stale: boolean) {
  if (stale) return { status: "blocked", reason: "Saved inputs have changed; qualify this lead again." };
  if (row.matchStatus === "excluded") return { status: "blocked", reason: "A required industry or region does not match." };
  if (reviewStatus === "rejected") return { status: "blocked", reason: "The fit review was rejected." };
  if ((row.uncertain || row.matchStatus === "uncertain") && reviewStatus !== "approved") return { status: "pending_review", reason: "Uncertain or borderline fit requires a saved review decision." };
  return { status: "ready", reason: "The fit gate is clear. This does not approve an outreach message or send anything." };
}
export async function qualificationView(database: SearchDatabase, ownerId: string, row: QualificationRecord) {
  let stale = true;
  try { stale = (await loadLeadEvaluation(database, ownerId, row.leadId, row.icpId)).fingerprint !== row.fingerprint; }
  catch (error) { if (!(error instanceof InputError) && !(error instanceof CompanySearchNotFoundError)) throw error; }
  return { ...row, stale, gate: qualificationGate(row, row.reviewItem?.status, stale) };
}

// Short row locks also guard against edits during qualification/review persistence.
// Preserve timestamps so these locks do not themselves make the saved evidence stale.
export async function lockEvaluation(database: SearchDatabase, evaluation: LeadEvaluation) {
  const profile = evaluation.icpRow.profile;
  const profileLock = await database.businessProfile.updateMany({ where: { id: profile.id, ownerId: profile.ownerId, updatedAt: profile.updatedAt }, data: { updatedAt: profile.updatedAt } });
  const leadLock = await database.lead.updateMany({ where: { id: evaluation.lead.id, ownerId: evaluation.lead.ownerId, updatedAt: evaluation.lead.updatedAt }, data: { updatedAt: evaluation.lead.updatedAt } });
  const company = evaluation.lead.company;
  const companyLock = company ? await database.company.updateMany({ where: { id: company.id, updatedAt: company.updatedAt }, data: { updatedAt: company.updatedAt } }) : null;
  if (profileLock.count !== 1 || leadLock.count !== 1 || (companyLock && companyLock.count !== 1)) throw new QualificationConflictError("The lead or profile changed. Reload and qualify it again.");
}
function snapshot(evaluation: LeadEvaluation) {
  return JSON.parse(JSON.stringify({ facts: evaluation.facts, sources: evaluation.sources, scoring: evaluation.scoring,
    matching: evaluation.matching, targets: evaluation.icp, sourceUpdatedAt: evaluation.lead.updatedAt,
    sourceRetrievedAt: evaluation.lead.retrievedAt, lead: { email: evaluation.lead.email, provider: evaluation.lead.provider },
  }));
}
export function createQualificationsService(database: () => SearchDatabase = getDatabase) {
  return {
    async qualify(ownerId: string, leadId: string, icpId: string) {
      const evaluation = await loadLeadEvaluation(database(), ownerId, leadId, icpId);
      const row = await inTransaction(database(), async tx => {
        await lockEvaluation(tx, evaluation);
        const fresh = await loadLeadEvaluation(tx, ownerId, leadId, icpId);
        if (fresh.fingerprint !== evaluation.fingerprint) throw new QualificationConflictError("The scoring inputs changed. Reload and try again.");
        const existing = await tx.qualification.findUnique({ where: { ownerId_leadId_icpId_fingerprint: { ownerId, leadId, icpId, fingerprint: fresh.fingerprint } }, include: qualificationInclude });
        if (existing) return existing;
        const requiresReview = fresh.matching.status !== "excluded" && fresh.scoring.uncertain;
        return tx.qualification.create({ data: { ownerId, leadId, icpId, fingerprint: fresh.fingerprint,
          rulesVersion: fresh.scoring.version, score: fresh.scoring.score, possibleScore: fresh.scoring.possibleScore,
          category: fresh.scoring.category, matchStatus: fresh.matching.status, uncertain: fresh.scoring.uncertain,
          snapshot: snapshot(fresh), sourceRunId: null,
          ...(requiresReview ? { reviewItem: { create: { ownerId } } } : {}),
        }, include: qualificationInclude });
      });
      return qualificationView(database(), ownerId, row);
    },
    async list(ownerId: string, leadId: string, take: number, skip: number) {
      if (!isUuid(leadId) || !await database().lead.findFirst({ where: { id: leadId, ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Lead not found.");
      const rows = await database().qualification.findMany({ where: { ownerId, leadId }, take: take + 1, skip, orderBy: [{ createdAt: "desc" }, { id: "desc" }], include: qualificationInclude });
      const profiles = await database().businessProfile.findMany({ where: { ownerId, selectedIcpId: { not: null } }, select: { id: true, description: true, selectedIcpId: true }, take: 100, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      const icps = await database().icp.findMany({ where: { id: { in: profiles.map(profile => profile.selectedIcpId!) }, profile: { ownerId } }, select: { id: true, profileId: true } });
      return { qualifications: await Promise.all(rows.slice(0, take).map(row => qualificationView(database(), ownerId, row))),
        nextOffset: rows.length > take ? skip + take : null,
        availableIcps: profiles.filter(profile => icps.some(icp => icp.id === profile.selectedIcpId && icp.profileId === profile.id)).map(profile => ({ id: profile.selectedIcpId!, profileId: profile.id, description: profile.description.slice(0, 120) })),
      };
    },
  };
}
