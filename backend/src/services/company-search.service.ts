import { createHash } from "node:crypto";
import type { CompanySearch, PrismaClient } from "../generated/prisma/client.ts";
import { getDatabase } from "../database.ts";
import { getHunterClient, savedDiscovery, type HunterClient } from "../integrations/hunter-discover.ts";
import { companySearchInput, type CompanySearchCriteria } from "../validators/company-search.validation.ts";
import { InputError, isUuid } from "../validators/crm.validation.ts";
import { parseIcp } from "./ai/icp.ts";

export class CompanySearchNotFoundError extends Error {}
const missing = () => new CompanySearchNotFoundError("Company search or business profile not found.");
type Context = { profileId: string | null; icpId: string | null };
export interface CompanySearchOptions { now?: () => Date }
export function normalizedSearch(criteria: CompanySearchCriteria) {
  return {
    ...(criteria.query ? { query: criteria.query.replace(/\s+/g, " ").trim() } : {}),
    ...(criteria.industries ? { industries: [...criteria.industries].sort() } : {}),
    ...(criteria.countries ? { countries: [...criteria.countries].sort() } : {}),
    ...(criteria.headcounts ? { headcounts: [...criteria.headcounts].sort() } : {}),
  };
}
export function companyCriteriaHash(criteria: CompanySearchCriteria) {
  return createHash("sha256").update(JSON.stringify({ endpoint: "discover", criteria: normalizedSearch(criteria) })).digest("hex");
}
export function createCompanySearchService(
  database: () => PrismaClient = getDatabase,
  client: () => HunterClient = getHunterClient,
  options: CompanySearchOptions = {},
) {
  const now = options.now ?? (() => new Date());
  const pending = new Map<string, Promise<Awaited<ReturnType<typeof runSearch>>>>();

  async function response(row: CompanySearch, source: "live" | "cached" | "saved", limit = row.requestLimit ?? 3) {
    const result = savedDiscovery(row.evidence);
    const companies = result.companies.slice(0, limit);
    const saved = await database().prospect.findMany({ where: { ownerId: row.ownerId, domain: { in: companies.map(company => company.domain) } }, select: { id: true, domain: true } });
    return {
      id: row.id, ...result, source, expiresAt: row.expiresAt?.toISOString() ?? null,
      stale: !row.expiresAt || row.expiresAt <= now(),
      companies: companies.map(company => ({ ...company, prospectId: saved.find(item => item.domain === company.domain)?.id ?? null })),
    };
  }
  async function runSearch(ownerId: string, criteria: CompanySearchCriteria, limit: number, context: Context, hash: string) {
    // Resolve configuration before reserving quota. Cache reads do not need a key.
    const provider = client();
    // Discover is free: record attempts for diagnostics without paid-style quotas.
    // Provider rate/concurrency limits still apply in the Hunter client.
    const reservation = await database().discoveryUsage.create({ data: { ownerId, status: "reserved", createdAt: now() }, select: { id: true } });
    try {
      const result = await provider.searchCompanies(criteria, limit);
      const expiresAt = new Date(now().getTime() + (result.companies.length ? 24 : 1) * 60 * 60 * 1000);
      const stored = await database().companySearch.create({ data: {
        ownerId, ...context, provider: "hunter", criteriaHash: hash, requestLimit: limit, expiresAt,
        criteria: JSON.parse(JSON.stringify(criteria)), evidence: JSON.parse(JSON.stringify(result)), retrievedAt: new Date(result.retrievedAt),
      } });
      await database().discoveryUsage.update({ where: { id: reservation.id }, data: { status: "succeeded", searchId: stored.id } });
      return response(stored, "live", limit);
    } catch (error) {
      await database().discoveryUsage.update({ where: { id: reservation.id }, data: { status: "failed" } });
      throw error;
    }
  }
  async function search(ownerId: string, input: unknown, limit: number, context: Context, refresh: boolean) {
    const criteria = normalizedSearch(companySearchInput(input, limit));
    if (!isUuid(ownerId) || !await database().user.findUnique({ where: { id: ownerId }, select: { id: true } })) throw new InputError({ owner: "An authenticated user is required." });
    const hash = companyCriteriaHash(criteria);
    const key = JSON.stringify([ownerId, context.profileId, context.icpId, hash, limit, refresh]);
    const existing = pending.get(key);
    if (existing) return existing;
    async function perform() {
      if (!refresh) {
        const cached = await database().companySearch.findFirst({ where: {
          ownerId, ...context, provider: "hunter", criteriaHash: hash, requestLimit: { gte: limit }, expiresAt: { gt: now() },
        }, orderBy: [{ retrievedAt: "desc" }, { id: "desc" }] });
        if (cached) return response(cached, "cached", limit);
      }
      return runSearch(ownerId, criteria, limit, context, hash);
    }
    const operation = perform();
    pending.set(key, operation);
    try { return await operation; } finally { if (pending.get(key) === operation) pending.delete(key); }
  }

  async function ownedProfile(ownerId: string, profileId: string) {
    const profile = isUuid(profileId) ? await database().businessProfile.findFirst({ where: { id: profileId, ownerId } }) : null;
    if (!profile) throw missing();
    return profile;
  }
  return {
    searchCompanies: (ownerId: string, input: unknown, limit: number) => search(ownerId, input, limit, { profileId: null, icpId: null }, false),
    async searchForProfile(ownerId: string, profileId: string, limit: number, refresh = false) {
      const profile = await ownedProfile(ownerId, profileId);
      if (!profile.selectedIcpId) throw new InputError({ icp: "Select an ICP version before finding companies." });
      const selected = await database().icp.findFirst({ where: { id: profile.selectedIcpId, profileId: profile.id } });
      if (!selected) throw new InputError({ icp: "Select a valid ICP version for this profile." });
      const icp = parseIcp(JSON.stringify(selected.content), { description: profile.description, targetIndustries: profile.targetIndustries, regions: profile.regions, companySize: profile.companySize, notes: profile.notes });
      const query = "Find companies in these industries: " + icp.targetIndustries.join(", ") + ". Regions: " + icp.regions.join(", ") + ". Company size: " + icp.companySize + ".";
      return search(ownerId, { query }, limit, { profileId: profile.id, icpId: selected.id }, refresh);
    },
    async latestForProfile(ownerId: string, profileId: string) {
      const profile = await ownedProfile(ownerId, profileId);
      if (!profile.selectedIcpId) return null;
      const row = await database().companySearch.findFirst({ where: { ownerId, profileId, icpId: profile.selectedIcpId }, orderBy: [{ retrievedAt: "desc" }, { id: "desc" }] });
      return row ? response(row, "saved") : null;
    },
    async findOwned(ownerId: string, id: string) {
      const row = isUuid(id) ? await database().companySearch.findFirst({ where: { id, ownerId } }) : null;
      if (!row) throw missing();
      return response(row, "saved");
    },
    async saveReviewed(ownerId: string, searchId: string, domain: string, actor: "user" | "agent" = "user") {
      const row = isUuid(searchId) ? await database().companySearch.findFirst({ where: { id: searchId, ownerId } }) : null;
      if (!row) throw missing();
      const result = savedDiscovery(row.evidence);
      const company = result.companies.find(item => item.domain === domain);
      if (!company) throw new InputError({ domain: "Choose a company from this saved search." });
      return database().prospect.upsert({ where: { ownerId_domain: { ownerId, domain } }, update: {
        sourceSearchId: row.id, retrievedAt: new Date(result.retrievedAt),
        ...(company.name ? { name: company.name } : {}),
        sourceEvidence: { ...company.sourceEvidence, savedBy: actor },
      }, create: {
        ownerId, domain, name: company.name, provider: "hunter", sourceSearchId: row.id,
        sourceEvidence: { ...company.sourceEvidence, savedBy: actor }, retrievedAt: new Date(result.retrievedAt),
      } });
    },
    async saveAllReviewed(ownerId: string, searchId: string) {
      const row = isUuid(searchId) ? await database().companySearch.findFirst({ where: { id: searchId, ownerId } }) : null;
      if (!row) throw missing();
      const result = savedDiscovery(row.evidence);
      const inserted = result.companies.length ? await database().prospect.createMany({ skipDuplicates: true, data: result.companies.map(company => ({
        ownerId, domain: company.domain, name: company.name, provider: "hunter", sourceSearchId: row.id,
        sourceEvidence: { ...company.sourceEvidence, savedBy: "user" }, retrievedAt: new Date(result.retrievedAt),
      })) }) : { count: 0 };
      const companies = await database().prospect.findMany({ where: { ownerId, domain: { in: result.companies.map(company => company.domain) } }, select: { id: true, domain: true } });
      return { savedCount: inserted.count, alreadySavedCount: result.companies.length - inserted.count, companies };
    },
    async listProspects(ownerId: string, take: number, skip: number) {
      const rows = await database().prospect.findMany({ where: { ownerId }, take: take + 1, skip, orderBy: [{ reviewedAt: "desc" }, { id: "desc" }] });
      return { companies: rows.slice(0, take), nextOffset: rows.length > take ? skip + take : null };
    },
    budget: async (_ownerId: string) => ({ free: true, maximumCompanies: 100 }),
  };
}
