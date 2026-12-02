import { isIP } from "node:net";
import { companySearchInput, MAX_SEARCH_COMPANIES, type CompanySearchCriteria } from "../validators/company-search.validation.ts";

export class HunterError extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
type Fetcher = (url: URL, options: RequestInit) => Promise<Response>;
type CompanySuggestion = {
  provider: "hunter"; domain: string; name: string | null;
  industry: null; country: null; headcount: null;
  sourceEvidence: { endpoint: "discover"; domain: string; organization: string | null };
};
export interface DiscoveryResult {
  companies: CompanySuggestion[];
  retrievedAt: string;
  appliedFilters: Record<string, unknown> | null;
  provenance: "live";
}
export interface HunterClient {
  searchCompanies(criteria: CompanySearchCriteria, limit: number): Promise<DiscoveryResult>;
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function safeFilters(value: unknown): Record<string, unknown> | null {
  if (!record(value)) return null;
  const allowed = ["organization", "headquarters_location", "industry", "headcount", "keywords", "company_type"];
  function clean(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(clean);
    if (!record(item)) return item;
    return Object.fromEntries(Object.entries(item).filter(([key]) => !/api.?key|token|authorization|secret|password/i.test(key)).map(([key, nested]) => [key, clean(nested)]));
  }
  return Object.fromEntries(Object.entries(value).filter(([key]) => allowed.includes(key)).map(([key, item]) => [key, clean(item)]));
}
async function readBody(response: Response): Promise<unknown> {
  if (!response.body) throw new HunterError("INVALID_RESPONSE", "Hunter returned an empty response.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024 * 1024) { await reader.cancel(); throw new HunterError("INVALID_RESPONSE", "Hunter response exceeded the size limit."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new HunterError("INVALID_RESPONSE", "Hunter returned invalid JSON."); }
}
function mapResponse(body: unknown, limit: number): Omit<DiscoveryResult, "retrievedAt" | "provenance"> {
  if (!record(body) || !Array.isArray(body.data) || body.data.length > 100) throw new HunterError("INVALID_RESPONSE", "Hunter returned an unexpected company response.");
  const companies: CompanySuggestion[] = [];
  const seen = new Set<string>();
  for (const raw of body.data) {
    if (!record(raw) || typeof raw.domain !== "string") throw new HunterError("INVALID_RESPONSE", "Hunter returned an invalid company domain.");
    const domain = raw.domain.trim().toLowerCase();
    if (domain.length > 253 || isIP(domain) || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) throw new HunterError("INVALID_RESPONSE", "Hunter returned an invalid company domain.");
    if (raw.organization !== undefined && raw.organization !== null && (typeof raw.organization !== "string" || raw.organization.length > 300)) throw new HunterError("INVALID_RESPONSE", "Hunter returned an invalid company name.");
    if (seen.has(domain)) continue;
    seen.add(domain);
    const name = typeof raw.organization === "string" ? raw.organization.trim() || null : null;
    if (companies.length < limit) companies.push({ provider: "hunter", domain, name, industry: null, country: null, headcount: null, sourceEvidence: { endpoint: "discover", domain, organization: name } });
  }
  const filters = record(body.meta) ? safeFilters(body.meta.filters) : null;
  return { companies, appliedFilters: filters };
}
export function savedDiscovery(value: unknown): DiscoveryResult {
  if (!record(value) || !Array.isArray(value.companies) || typeof value.retrievedAt !== "string" || !Number.isFinite(Date.parse(value.retrievedAt))) throw new HunterError("INVALID_RESPONSE", "Saved company results are unavailable. Try a fresh search.");
  const mapped = mapResponse({ data: value.companies.map(company => record(company) ? { domain: company.domain, organization: company.name } : null), meta: { filters: value.appliedFilters } }, MAX_SEARCH_COMPANIES);
  return { ...mapped, retrievedAt: new Date(value.retrievedAt).toISOString(), provenance: "live" };
}
export function createHunterClient(options: { apiKey?: string; fetcher?: Fetcher; timeoutMs?: number; now?: () => number } = {}): HunterClient {
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 15000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new HunterError("INVALID_CONFIG", "Invalid Hunter timeout configuration.");
  const requests: number[] = [];
  let pending = 0;
  return { async searchCompanies(input, limit) {
    const criteria = companySearchInput(input, limit);
    const key = options.apiKey?.trim();
    if (!key) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before company discovery.");
    const time = now();
    while (requests.length && requests[0] <= time - 60000) requests.shift();
    if (pending >= 2 || requests.length >= 30 || requests.filter(value => value > time - 1000).length >= 4) throw new HunterError("RATE_LIMITED", "Company discovery is busy. Try again shortly.");
    const payload = {
      ...(criteria.query ? { query: criteria.query } : {}),
      ...(criteria.industries ? { industry: { include: criteria.industries } } : {}),
      ...(criteria.countries ? { headquarters_location: { include: criteria.countries.map(country => ({ country })) } } : {}),
      ...(criteria.headcounts ? { headcount: criteria.headcounts } : {}), limit,
    };
    pending++; requests.push(time);
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        (async () => {
          const response = await fetcher(new URL("https://api.hunter.io/v2/discover"), { method: "POST", redirect: "error", headers: { "Content-Type": "application/json", "X-API-KEY": key }, body: JSON.stringify(payload), signal: controller.signal });
          if (response.status === 401) throw new HunterError("INVALID_KEY", "Hunter rejected the API key. Check the configured credentials.");
          if (response.status === 429) throw new HunterError("LIMIT_REACHED", "Hunter usage or rate limit reached. Check the account limits.");
          if (response.status >= 500) throw new HunterError("UNAVAILABLE", "Hunter is temporarily unavailable.");
          const body = await readBody(response);
          if (response.status === 403) {
            const noAccess = record(body) && Array.isArray(body.errors) && body.errors.some(error => record(error) && error.id === "no_discover_access");
            throw new HunterError(noAccess ? "ACCESS_DENIED" : "RATE_LIMITED", noAccess ? "This Hunter account does not have Discover access." : "Hunter rejected or rate-limited this request.");
          }
          if (!response.ok) throw new HunterError("INVALID_QUERY", "Hunter could not apply these search criteria. Review filters and account access.");
          return mapResponse(body, limit);
        })(),
        new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new HunterError("TIMEOUT", "Hunter request timed out.")); }, timeoutMs); }),
      ]);
      return { ...result, retrievedAt: new Date(now()).toISOString(), provenance: "live" };
    } catch (error) {
      if (error instanceof HunterError) throw error;
      throw new HunterError("UNAVAILABLE", "Unable to reach Hunter. Try again later.");
    } finally { clearTimeout(timer); controller.abort(); pending--; }
  } };
}
let sharedClient: HunterClient | undefined;
export function getHunterClient() {
  if (!process.env.HUNTER_API_KEY?.trim()) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before company discovery.");
  sharedClient ??= createHunterClient({ apiKey: process.env.HUNTER_API_KEY });
  return sharedClient;
}
