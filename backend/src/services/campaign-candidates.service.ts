import type { PrismaClient } from "../generated/prisma/client.ts";
import { candidateFacts } from "./candidates.service.ts";
import { parseIcp } from "./ai/icp.ts";
import { matchLead, scoreLead } from "./scoring.service.ts";
import { suppressionHash } from "./suppression.service.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
export function rankCampaignCandidates<T extends {
    id: string;
    stage: string;
    email: string;
    updatedAt: Date;
    retrievedAt: Date | null;
    activities: unknown[];
    industry: string | null;
    country: string | null;
    jobTitle: string | null;
    company: {
        industry: string | null;
        country: string | null;
        headcount: string | null;
    } | null;
}>(rows: T[], icp: Parameters<typeof scoreLead>[1], suppressed: Set<string>, now = new Date()) {
    return rows.flatMap(lead => {
        if (lead.stage !== "new" || lead.activities.length || suppressed.has(suppressionHash(lead.email)))
            return [];
        const { facts, sources } = candidateFacts(lead);
        const matching = matchLead(facts, icp);
        const scoring = scoreLead(facts, icp);
        if (matching.status === "excluded" || scoring.possibleScore < 75)
            return [];
        const evidenceDate = lead.retrievedAt ?? lead.updatedAt;
        const stale = now.getTime() - evidenceDate.getTime() > 30 * 86400000;
        return [{ leadId: lead.id, facts, sources, score: scoring.score, possibleScore: scoring.possibleScore, uncertain: scoring.uncertain, stale, ready: !stale && !scoring.uncertain && scoring.category === "High Fit", updatedAt: lead.updatedAt.toISOString() }];
    }).sort((a, b) => Number(b.ready) - Number(a.ready) || Number(a.stale) - Number(b.stale) || b.score - a.score || a.leadId.localeCompare(b.leadId));
}
export function createCampaignCandidatesService(database: () => PrismaClient) {
    return {
        async inspect(ownerId: string, profileId: string, icpId: string, limit = 3, runId?:string, includeHunterContact=false) {
            const icp = await database().icp.findFirst({ where: { id: icpId, profileId, profile: { ownerId } }, include: { profile: true } });
            if (!icp)
                throw new CompanySearchNotFoundError("Campaign ICP not found.");
            const targets = parseIcp(JSON.stringify(icp.content), icp.profile);
            // Bound local scanning; rank the evidence, rather than taking the newest three blindly.
            const leads = await database().lead.findMany({ where: { ownerId, stage: "new" }, take: 201, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], include: { company: true, activities: { where: { type: "simulated_contact" }, select: { id: true }, take: 1 } } });
            const hashes = leads.slice(0, 200).map(lead => suppressionHash(lead.email));
            const blocked = await database().suppression.findMany({ where: { ownerId, emailHash: { in: hashes } }, select: { emailHash: true } });
            const ranked = rankCampaignCandidates(leads.slice(0, 200), targets, new Set(blocked.map(row => row.emailHash)));
            const importedIds=new Set(leads.filter(lead=>runId&&lead.sourceEvidence&&typeof lead.sourceEvidence==="object"&&!Array.isArray(lead.sourceEvidence)&&lead.sourceEvidence.campaignRunId===runId).map(lead=>lead.id));
            const imported=ranked.filter(lead=>importedIds.has(lead.leadId)&&!lead.stale).slice(0,limit);
            const reused = ranked.filter(lead=>!importedIds.has(lead.leadId)&&!lead.stale).slice(0,Math.max(0,limit-1));
            const selected = includeHunterContact
              ? [...imported.slice(0,limit-reused.length),...reused]
              : ranked.slice(0, limit);
            return { importedLeadIds: [...importedIds], icp: targets, businessDescription: icp.profile.description.slice(0, 1800), selected, readyCount: selected.filter(row => row.ready).length, scanned: Math.min(leads.length, 200), scanLimitReached: leads.length > 200 };
        },
    };
}
