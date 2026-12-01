import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { SCORE_VERSION } from "./scoring.service.ts";

type Event = { id: string; type: string; at: Date; summary: string; simulated: boolean };
export function createCrmReportingService(database: () => PrismaClient = getDatabase) {
  return {
    async activities(ownerId: string, leadId: string, take: number, skip: number) {
      if (!isUuid(leadId) || !await database().lead.findFirst({ where: { id: leadId, ownerId }, select: { id: true } })) throw new CompanySearchNotFoundError("Lead not found.");
      const window = Math.min(skip + take + 1, 501);
      const [activities, qualifications, fitReviews, drafts, draftReviews, replyReviews] = await Promise.all([
        database().activity.findMany({ where: { leadId, lead: { ownerId } }, take: window, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
        database().qualification.findMany({ where: { ownerId, leadId }, take: window, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, createdAt: true, score: true, category: true, uncertain: true } }),
        database().reviewItem.findMany({ where: { ownerId, qualification: { leadId, ownerId }, decidedAt: { not: null } }, take: window, orderBy: [{ decidedAt: "desc" }, { id: "desc" }], select: { id: true, decidedAt: true, status: true } }),
        database().outreachDraft.findMany({ where: { ownerId, leadId }, take: window, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, createdAt: true } }),
        database().outreachDraft.findMany({ where: { ownerId, leadId, reviewedAt: { not: null } }, take: window, orderBy: [{ reviewedAt: "desc" }, { id: "desc" }], select: { id: true, reviewedAt: true, status: true } }),
        database().followUpReview.findMany({ where: { ownerId, leadId, decidedAt: { not: null } }, take: window, orderBy: [{ decidedAt: "desc" }, { id: "desc" }], select: { id: true, decidedAt: true, status: true } }),
      ]);
      const events: Event[] = [
        ...activities.map(row => {
          const details = row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {};
          const classification = typeof details.classification === "string" ? details.classification.replaceAll("_", " ").slice(0, 100) : "saved";
          const summary = row.type === "simulated_contact" ? "Simulated contact recorded" : row.type === "simulated_reply" ? `Simulated reply: ${classification}` : row.type === "reply_review" ? `Reply intent reviewed: ${classification}` : row.type === "agent_research" ? "Agent research logged" : "CRM activity recorded";
          return { id: `activity:${row.id}`, type: row.type, at: row.createdAt, summary, simulated: details.simulated === true };
        }),
        ...qualifications.map(row => ({ id: `qualification:${row.id}`, type: "qualification", at: row.createdAt, summary: `${row.uncertain ? "Provisional fit" : "Lead fit"}: ${row.score}/100 · ${row.category}`, simulated: false })),
        ...fitReviews.map(row => ({ id: `fit_review:${row.id}`, type: "fit_review", at: row.decidedAt!, summary: `Fit review ${row.status}`, simulated: false })),
        ...drafts.map(row => ({ id: `draft:${row.id}`, type: "draft", at: row.createdAt, summary: "Outreach draft requested", simulated: false })),
        ...draftReviews.map(row => ({ id: `draft_review:${row.id}`, type: "draft_review", at: row.reviewedAt!, summary: `Outreach draft ${row.status}`, simulated: false })),
        ...replyReviews.map(row => ({ id: `reply_review:${row.id}`, type: "follow_up_review", at: row.decidedAt!, summary: `Reply or follow-up review ${row.status}`, simulated: false })),
      ];
      events.sort((a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id));
      const more = events.length > skip + take;
      return { events: events.slice(skip, Math.min(skip + take, 500)), nextOffset: more && skip + take < 500 ? skip + take : null, historyWindowLimit: 500, olderEventsOmitted: more && skip + take >= 500 };
    },
    async summary(ownerId: string) {
      const [result] = await database().$queryRaw<Array<Record<string, number>>>(Prisma.sql`
        WITH fresh_fit AS (
          SELECT DISTINCT q.lead_id FROM qualifications q JOIN leads l ON l.id = q.lead_id AND l.owner_id = q.owner_id
          JOIN icps i ON i.id = q.icp_id JOIN business_profiles p ON p.id = i.profile_id AND p.owner_id = q.owner_id
          LEFT JOIN companies c ON c.id = l.company_id LEFT JOIN review_items r ON r.qualification_id = q.id AND r.owner_id = q.owner_id
          WHERE q.owner_id = ${ownerId}::uuid AND p.selected_icp_id = q.icp_id AND q.rules_version = ${SCORE_VERSION}
            AND q.match_status <> 'excluded' AND (q.category = 'High Fit' OR r.status = 'approved')
            AND (NOT q.uncertain AND q.match_status <> 'uncertain' OR r.status = 'approved') AND coalesce(r.status, '') <> 'rejected'
            AND q.created_at >= l.updated_at AND q.created_at >= p.updated_at AND q.created_at >= coalesce(c.updated_at, l.updated_at)
            AND NOT EXISTS (SELECT 1 FROM qualifications newer WHERE newer.owner_id = q.owner_id AND newer.lead_id = q.lead_id AND newer.icp_id = q.icp_id AND (newer.created_at, newer.id) > (q.created_at, q.id))
            AND NOT EXISTS (SELECT 1 FROM suppressions s WHERE s.owner_id = q.owner_id AND s.email_hash = encode(sha256(convert_to(lower(btrim(l.email)), 'UTF8')), 'hex'))
        ) SELECT
          (SELECT count(*)::integer FROM leads WHERE owner_id = ${ownerId}::uuid) AS leads,
          (SELECT count(*)::integer FROM fresh_fit) AS qualified,
          (SELECT count(DISTINCT a.lead_id)::integer FROM activities a JOIN leads l ON l.id = a.lead_id WHERE l.owner_id = ${ownerId}::uuid AND a.type = 'simulated_contact') AS contacted,
          (SELECT count(DISTINCT lead_id)::integer FROM lead_responses WHERE owner_id = ${ownerId}::uuid) AS replied,
          (SELECT count(*)::integer FROM lead_responses WHERE owner_id = ${ownerId}::uuid) AS responses,
          (SELECT count(*)::integer FROM opportunities WHERE owner_id = ${ownerId}::uuid AND status = 'open' AND simulated = true) AS opportunities,
          (SELECT count(*)::integer FROM review_items WHERE owner_id = ${ownerId}::uuid AND status = 'pending') AS "fitReviews",
          (SELECT count(*)::integer FROM follow_up_reviews WHERE owner_id = ${ownerId}::uuid AND status = 'pending') AS "replyReviews",
          (SELECT count(*)::integer FROM outreach_drafts WHERE owner_id = ${ownerId}::uuid AND status IN ('pending_review', 'held', 'failed')) AS "draftReviews",
          (SELECT count(*)::integer FROM workflow_runs WHERE owner_id = ${ownerId}::uuid AND status IN ('queued', 'running')) AS "activeWorkflows",
          (SELECT count(*)::integer FROM suppressions WHERE owner_id = ${ownerId}::uuid) AS suppressed
      `);
      return { ...result, simulatedOutreach: true, generatedAt: new Date().toISOString(), qualificationPolicy: "Current selected ICP, latest saved fit assessment, unchanged fact timestamps and clear fit gate. Opt-outs excluded." };
    },
  };
}
