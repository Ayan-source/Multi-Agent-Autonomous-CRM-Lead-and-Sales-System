import type { EmailVerification, Lead } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { getHunterVerificationClient, mapEmailVerification, type EmailVerificationResult, type HunterVerificationClient } from "../integrations/hunter-verification.ts";
import { HunterError } from "../integrations/hunter-discover.ts";
import { isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase, SearchBudgetLimits } from "./discovery-budget.service.ts";
import { hunterToolBudget, hunterToolLimits, inTransaction, reserveHunterTool } from "./hunter-budget.service.ts";

export class VerificationConflictError extends Error {}
export interface EmailVerificationOptions { now?: () => Date; limits?: SearchBudgetLimits }
function evidence(result: EmailVerificationResult) {
  return { data: { email: result.email, status: result.status, score: result.score, ...result.checks,
    verification: { date: result.providerVerifiedAt?.slice(0, 10) ?? null },
  } };
}
export function createEmailVerificationService(database: () => SearchDatabase = getDatabase, client: () => HunterVerificationClient = getHunterVerificationClient, options: EmailVerificationOptions = {}) {
  const now = options.now ?? (() => new Date());
  const limits = options.limits ?? hunterToolLimits("verification");
  const pending = new Map<string, Promise<Awaited<ReturnType<typeof perform>>>>();
  async function ownedLead(ownerId: string, leadId: string) {
    const lead = isUuid(leadId) ? await database().lead.findFirst({ where: { id: leadId, ownerId } }) : null;
    if (!lead) throw new CompanySearchNotFoundError("Lead not found."); return lead;
  }
  function response(row: EmailVerification, source: "live" | "cached" | "saved") {
    const result = mapEmailVerification(row.evidence, row.email, row.checkedAt);
    if (result.status !== row.status) throw new HunterError("INVALID_RESPONSE", "Saved verification evidence is unavailable.");
    return { ...result, id: row.id, source, expiresAt: row.expiresAt.toISOString(), stale: row.expiresAt <= now() };
  }
  async function applyResult(tx: SearchDatabase, lead: Lead, result: EmailVerificationResult) {
    // The optimistic condition prevents a slow provider response from verifying an edited email,
    // including an address changed away and back while the request was running.
    const updated = await tx.lead.updateMany({ where: { id: lead.id, ownerId: lead.ownerId, email: lead.email, updatedAt: lead.updatedAt }, data:
      result.status === "pending" ? { updatedAt: lead.updatedAt } : {
        verificationStatus: result.status,
        verifiedAt: result.providerVerifiedAt ? new Date(result.providerVerifiedAt) : null,
      },
    });
    if (updated.count !== 1) throw new VerificationConflictError("The lead changed during verification. Reload the lead before trying again.");
  }
  async function perform(ownerId: string, lead: Lead, refresh: boolean) {
    const cached = await database().emailVerification.findFirst({ where: { ownerId, leadId: lead.id, email: lead.email }, orderBy: [{ checkedAt: "desc" }, { id: "desc" }] });
    // Even forced refresh cannot repeatedly poll a fresh pending request.
    if (cached && cached.expiresAt > now() && (!refresh || cached.status === "pending")) {
      const result = response(cached, "cached");
      await applyResult(database(), lead, result); return result;
    }
    const provider = client();
    const usage = await reserveHunterTool(database(), ownerId, "verification", now(), limits);
    try {
      const result = await provider.verifyBusinessEmail(lead.email);
      if (result.email !== lead.email) throw new HunterError("INVALID_RESPONSE", "Hunter returned verification for another email.");
      const ttl = result.status === "pending" ? 60000 : ["valid", "invalid", "accept_all", "webmail", "disposable"].includes(result.status) ? 7 * 86400000 : 3600000;
      const row = await inTransaction(database(), async tx => {
        await applyResult(tx, lead, result);
        const stored = await tx.emailVerification.create({ data: { ownerId, leadId: lead.id, email: lead.email,
          status: result.status, evidence: evidence(result), checkedAt: new Date(result.checkedAt),
          providerVerifiedAt: result.providerVerifiedAt ? new Date(result.providerVerifiedAt) : null, expiresAt: new Date(now().getTime() + ttl),
        } });
        await tx.hunterToolUsage.update({ where: { id: usage.id }, data: { status: "succeeded" } }); return stored;
      });
      return response(row, "live");
    } catch (error) {
      await database().hunterToolUsage.update({ where: { id: usage.id }, data: { status: "failed" } }); throw error;
    }
  }
  return {
    async latest(ownerId: string, leadId: string) {
      const lead = await ownedLead(ownerId, leadId);
      const row = await database().emailVerification.findFirst({ where: { ownerId, leadId, email: lead.email }, orderBy: [{ checkedAt: "desc" }, { id: "desc" }] });
      return row ? response(row, "saved") : null;
    },
    async verify(ownerId: string, leadId: string, refresh = false) {
      const lead = await ownedLead(ownerId, leadId);
      const key = JSON.stringify([ownerId, leadId, lead.email, lead.updatedAt, refresh]);
      const existing = pending.get(key); if (existing) return existing;
      const operation = perform(ownerId, lead, refresh); pending.set(key, operation);
      try { return await operation; } finally { if (pending.get(key) === operation) pending.delete(key); }
    },
    budget: (ownerId: string) => hunterToolBudget(database(), ownerId, "verification", now(), limits),
  };
}
