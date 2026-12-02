import type { ContactSearch } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { contactSearchInput, getHunterContactsClient, type ContactSearchResult, type HunterContactsClient } from "../integrations/hunter-contacts.ts";
import { HunterError } from "../integrations/hunter-discover.ts";
import { mapHunterDomainSearchResponse } from "../integrations/hunter-mapping.ts";
import { InputError, isUuid } from "../validators/crm.validation.ts";
import { CompanySearchNotFoundError } from "./company-search.service.ts";
import type { SearchDatabase, SearchBudgetLimits } from "./discovery-budget.service.ts";
import { hunterToolBudget, hunterToolLimits, inTransaction, reserveHunterTool } from "./hunter-budget.service.ts";
import { isSuppressed } from "./suppression.service.ts";
import { validateWorkflowState } from "./ai/workflow-state.ts";

export interface ContactSearchOptions { now?: () => Date; limits?: SearchBudgetLimits }
const missing = () => new CompanySearchNotFoundError("Saved company or contact search not found.");

// Persist only normalized evidence. Provider meta/params and credentials never enter this object.
function evidence(result: ContactSearchResult) {
  return { rejectedCount: result.rejectedCount, data: { domain: result.domain, emails: result.contacts.map(contact => ({
    value: contact.email, first_name: contact.contactName, position: contact.jobTitle,
    confidence: contact.confidence, type: contact.sourceEvidence.emailType, provenance: contact.sourceEvidence.provenance,
    sources: contact.sourceEvidence.sources.map(source => ({ uri: source.uri, domain: source.domain, extracted_on: source.extractedOn, last_seen_on: source.lastSeenOn, still_on_page: source.stillOnPage })),
    verification: { status: contact.verificationStatus, date: contact.verifiedAt?.toISOString().slice(0, 10) ?? null },
  })) } };
}
function storedContacts(row: ContactSearch) {
  const mapped = mapHunterDomainSearchResponse(row.evidence, row.retrievedAt);
  if (!mapped.ok || mapped.rejected.length || mapped.company?.domain !== row.domain) throw new HunterError("INVALID_RESPONSE", "Saved contacts are unavailable. Try a fresh lookup.");
  return mapped.leads;
}
export function createContactSearchService(database: () => SearchDatabase = getDatabase, client: () => HunterContactsClient = getHunterContactsClient, options: ContactSearchOptions = {}) {
  const now = options.now ?? (() => new Date());
  const limits = options.limits ?? hunterToolLimits("contacts");
  const pending = new Map<string, Promise<Awaited<ReturnType<typeof perform>> >>();
  async function ownedCompany(ownerId: string, prospectId: string) {
    const row = isUuid(prospectId) ? await database().prospect.findFirst({ where: { id: prospectId, ownerId } }) : null;
    if (!row) throw missing(); return row;
  }
  async function response(row: ContactSearch, source: "live" | "cached" | "saved", limit = row.requestLimit) {
    const contacts = storedContacts(row).slice(0, limit);
    const leads = await database().lead.findMany({ where: { ownerId: row.ownerId, email: { in: contacts.map(contact => contact.email) } }, select: { id: true, email: true } });
    const stored = row.evidence as { rejectedCount?: number };
    return { id: row.id, domain: row.domain, source, retrievedAt: row.retrievedAt.toISOString(), expiresAt: row.expiresAt.toISOString(), stale: row.expiresAt <= now(),
      rejectedCount: stored.rejectedCount ?? 0,
      contacts: contacts.map(contact => ({ ...contact, leadId: leads.find(lead => lead.email === contact.email)?.id ?? null })),
    };
  }
  async function perform(ownerId: string, prospectId: string, domain: string, limit: number, refresh: boolean) {
    if (!refresh) {
      const cached = await database().contactSearch.findFirst({ where: { ownerId, prospectId, domain, requestLimit: { gte: limit }, expiresAt: { gt: now() } }, orderBy: [{ retrievedAt: "desc" }, { id: "desc" }] });
      if (cached) return response(cached, "cached", limit);
    }
    const provider = client();
    const usage = await reserveHunterTool(database(), ownerId, "contacts", now(), limits);
    try {
      const result = await provider.findBusinessContacts(domain, limit);
      if (result.domain !== domain) throw new HunterError("INVALID_RESPONSE", "Hunter returned contacts for another domain.");
      const row = await inTransaction(database(), async tx => {
        const stored = await tx.contactSearch.create({ data: { ownerId, prospectId, domain, requestLimit: limit,
          evidence: JSON.parse(JSON.stringify(evidence(result))), retrievedAt: new Date(result.retrievedAt),
          expiresAt: new Date(now().getTime() + (result.contacts.length ? 24 : 1) * 3600000),
        } });
        await tx.hunterToolUsage.update({ where: { id: usage.id }, data: { status: "succeeded" } });
        return stored;
      });
      return response(row, "live", limit);
    } catch (error) {
      await database().hunterToolUsage.update({ where: { id: usage.id }, data: { status: "failed" } });
      throw error;
    }
  }
  return {
    detail: ownedCompany,
    async latest(ownerId: string, prospectId: string) {
      await ownedCompany(ownerId, prospectId);
      const row = await database().contactSearch.findFirst({ where: { ownerId, prospectId }, orderBy: [{ retrievedAt: "desc" }, { id: "desc" }] });
      return row ? response(row, "saved") : null;
    },
    async lookup(ownerId: string, prospectId: string, limit: number, refresh = false) {
      const company = await ownedCompany(ownerId, prospectId);
      contactSearchInput(company.domain, limit);
      const key = JSON.stringify([ownerId, prospectId, limit, refresh]);
      const existing = pending.get(key); if (existing) return existing;
      const operation = perform(ownerId, prospectId, company.domain, limit, refresh); pending.set(key, operation);
      try { return await operation; } finally { if (pending.get(key) === operation) pending.delete(key); }
    },
    async importReviewed(ownerId: string, searchId: string, email: string, actor: "user" | "agent" = "user", campaignRunId?: string) {
      const row = isUuid(searchId) ? await database().contactSearch.findFirst({ where: { id: searchId, ownerId } }) : null;
      if (!row) throw missing();
      const prospect = await ownedCompany(ownerId, row.prospectId);
      const contact = storedContacts(row).find(contact => contact.email === email);
      if (!contact) throw new InputError({ email: "Choose an email from this saved contact search." });
      return inTransaction(database(), async tx => {
        if (actor === "agent" && await isSuppressed(tx, ownerId, email)) return null;
        if (campaignRunId) {
          await tx.user.update({where:{id:ownerId},data:{updatedAt:new Date()}});
          const run=await tx.workflowRun.findFirst({where:{id:campaignRunId,ownerId,autonomous:true},select:{state:true}});
          if(!run)throw missing();
          const existing=await tx.lead.findUnique({where:{ownerId_email:{ownerId,email}},select:{id:true,email:true}});
          if(existing)return existing;
          if(await tx.lead.count({where:{ownerId,sourceEvidence:{path:["campaignRunId"],equals:campaignRunId}}})>=validateWorkflowState(run.state).contactCompanyLimit*10)return null;
        }
        const company = await tx.company.upsert({ where: { domain: row.domain }, update: {}, create: {
          domain: row.domain, name: prospect.name, provider: "hunter", sourceEvidence: { endpoint: "domain-search" }, retrievedAt: row.retrievedAt,
        } });
        return tx.lead.upsert({ where: { ownerId_email: { ownerId, email } }, update: {}, create: {
          ...contact, ownerId, companyId: company.id, sourceEvidence: { ...contact.sourceEvidence, savedBy: actor, ...(campaignRunId?{campaignRunId}:{}) },
        }, select: { id: true, email: true } });
      });
    },
    budget: (ownerId: string) => hunterToolBudget(database(), ownerId, "contacts", now(), limits),
  };
}
