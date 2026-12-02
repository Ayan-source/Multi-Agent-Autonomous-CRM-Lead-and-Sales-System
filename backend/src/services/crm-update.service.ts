import { createHash } from "node:crypto";
import type { LeadResponse } from "../generated/prisma/client.ts";
import type { SearchDatabase } from "./discovery-budget.service.ts";
import { isSuppressed } from "./suppression.service.ts";

/** Called inside the caller's transaction after it locks the owned lead. No outbound communication. */
export async function persistResponseOutcome(database: SearchDatabase, response: LeadResponse, reviewed = false, automatic = false) {
  const lead = await database.lead.findFirstOrThrow({ where: { id: response.leadId, ownerId: response.ownerId } });
  if (response.classification === "unsubscribe") await database.suppression.upsert({
    where: { ownerId_emailHash: { ownerId: response.ownerId, emailHash: response.emailHash } }, update: {},
    create: { ownerId: response.ownerId, emailHash: response.emailHash, reason: "Unsubscribe in simulated reply" },
  });
  const suppressed = await isSuppressed(database, response.ownerId, lead.email);
  const stage = suppressed ? "opted_out" : response.classification === "interested" ? "opportunity" : response.classification === "not_interested" ? "closed" : ["follow_up_required", "product_question"].includes(response.classification) ? "follow_up" : "reply_review";
  // CRM stage is not a scoring fact. Preserve the fact timestamp under the lead lock.
  await database.lead.update({ where: { id: lead.id }, data: { stage, updatedAt: lead.updatedAt } });
  if (suppressed || response.classification === "not_interested") await database.opportunity.updateMany({ where: { ownerId: response.ownerId, leadId: lead.id }, data: { status: suppressed ? "suppressed" : "closed_lost" } });
  if (!suppressed && response.classification === "interested") await database.opportunity.upsert({ where: { ownerId_leadId: { ownerId: response.ownerId, leadId: lead.id } }, update: { status: "open" },
    create: { ownerId: response.ownerId, leadId: lead.id, sourceResponseId: response.id, simulated: true } });
  if (!suppressed && ["follow_up_required", "review_needed"].includes(response.classification)) await database.followUpReview.upsert({ where: { responseId: response.id }, update: {}, create: { ownerId: response.ownerId, leadId: lead.id, responseId: response.id } });
  const type = automatic ? "reply_classification" : reviewed ? "reply_review" : "simulated_reply";
  const idempotencyKey = createHash("sha256").update(JSON.stringify([type, response.ownerId, response.id])).digest("hex");
  return database.activity.upsert({ where: { idempotencyKey }, update: {}, create: { leadId: lead.id, type, idempotencyKey,
    details: { responseId: response.id, classification: response.classification, simulated: true, sourceRunId: response.sourceRunId, decisionSource: automatic ? "model" : reviewed ? "human_review" : "rules" } } });
}
