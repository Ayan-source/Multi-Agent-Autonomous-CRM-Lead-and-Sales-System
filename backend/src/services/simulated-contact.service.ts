import { createHash } from "node:crypto";
import { getDatabase } from "../database.ts";
import type { PrismaClient } from "../generated/prisma/client.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { readyQualification, knowledgeFingerprint, OutreachConflictError,checkDraftReply } from "./outreach-drafts.service.ts";
import { lockEvaluation } from "./qualifications.service.ts";
import { suppressionHash } from "./suppression.service.ts";

const activityKey = (ownerId: string, draftId: string) => createHash("sha256").update(JSON.stringify(["simulated-contact-v1", ownerId, draftId])).digest("hex");
export function createSimulatedContactService(database: () => PrismaClient = getDatabase) {
  async function owned(ownerId: string, draftId: string) {
    const row = isUuid(draftId) ? await database().outreachDraft.findFirst({ where: { id: draftId, ownerId } }) : null;
    if (!row) throw new CompanySearchNotFoundError("Outreach draft not found."); return row;
  }
  return {
    async detail(ownerId: string, draftId: string) {
      const draft = await owned(ownerId, draftId);
      return database().activity.findFirst({ where: { leadId: draft.leadId, lead: { ownerId }, idempotencyKey: activityKey(ownerId, draftId) } });
    },
    async simulate(ownerId: string, draftId: string) {
      const draft = await owned(ownerId, draftId);
      if (draft.status !== "approved") throw new OutreachConflictError("Approve this supported draft before simulating contact.");
      const { evaluation } = await readyQualification(database(), ownerId, draft.qualificationId, draft.leadId);
      return database().$transaction(async tx => {
        await lockEvaluation(tx, evaluation);
        const { evaluation: fresh } = await readyQualification(tx, ownerId, draft.qualificationId, draft.leadId);
        const current = await tx.outreachDraft.findFirst({ where: { id: draftId, ownerId, status: "approved" } });
        if(current)await checkDraftReply(tx,current);
        if (!current || fresh.fingerprint !== current.qualificationFingerprint || await knowledgeFingerprint(tx, ownerId, fresh.icpRow.profileId) !== current.sourceFingerprint) throw new OutreachConflictError("This draft changed or is stale. Generate and review a new draft.");
        // No email/SMS client exists in this path. The only side effect is one labelled CRM activity.
        return tx.activity.upsert({ where: { idempotencyKey: activityKey(ownerId, draftId) }, update: {}, create: {
          leadId: draft.leadId, type: "simulated_contact", idempotencyKey: activityKey(ownerId, draftId),
          details: { draftId, subject: current.subject, body: current.body, emailHash: suppressionHash(fresh.lead.email), channel: "simulation", simulated: true, sourceRunId: current.sourceRunId },
        } });
      });
    },
  };
}
