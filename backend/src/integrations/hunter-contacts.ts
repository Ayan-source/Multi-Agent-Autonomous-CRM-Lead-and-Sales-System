import { isIP } from "node:net";
import { HunterError } from "./hunter-discover.ts";
import { mapHunterDomainSearchResponse, type HunterContactInput } from "./hunter-mapping.ts";
import { InputError } from "../validators/crm.validation.ts";

export interface ContactSearchResult {
  domain: string;
  contacts: HunterContactInput[];
  rejectedCount: number;
  retrievedAt: string;
}
export interface HunterContactsClient {
  findBusinessContacts(domain: string, limit: number): Promise<ContactSearchResult>;
}
type Fetcher = (url: URL, options: RequestInit) => Promise<Response>;

export function contactSearchInput(value: unknown, limit: unknown = 10) {
  const domain = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (domain.length > 253 || isIP(domain) || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) {
    throw new InputError({ domain: "Choose a valid company domain without a URL or path." });
  }
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10) {
    throw new InputError({ limit: "Choose between 1 and 10 contacts." });
  }
  return { domain, limit };
}

async function readBody(response: Response): Promise<unknown> {
  if (!response.body) throw new HunterError("INVALID_RESPONSE", "Hunter returned an empty contact response.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024 * 1024) {
        await reader.cancel();
        throw new HunterError("INVALID_RESPONSE", "Hunter contact response exceeded the size limit.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new HunterError("INVALID_RESPONSE", "Hunter returned invalid contact JSON."); }
}

export function createHunterContactsClient(options: { apiKey?: string; fetcher?: Fetcher; timeoutMs?: number; now?: () => number } = {}): HunterContactsClient {
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 15000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new HunterError("INVALID_CONFIG", "Invalid Hunter contact timeout configuration.");
  const requests: number[] = [];
  let pending = 0;
  return {
    async findBusinessContacts(value, requestedLimit) {
      const { domain, limit } = contactSearchInput(value, requestedLimit);
      const key = options.apiKey?.trim();
      if (!key) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before contact lookup.");
      const time = now();
      while (requests.length && requests[0] <= time - 60000) requests.shift();
      if (pending >= 2 || requests.length >= 30 || requests.filter(time => time > now() - 1000).length >= 4) {
        throw new HunterError("RATE_LIMITED", "Contact lookup is busy. Try again shortly.");
      }
      const url = new URL("https://api.hunter.io/v2/domain-search");
      url.searchParams.set("domain", domain);
      url.searchParams.set("limit", String(limit));
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      pending++; requests.push(time);
      try {
        return await Promise.race([
          (async () => {
            const response = await fetcher(url, { method: "GET", redirect: "error", headers: { "X-API-KEY": key }, signal: controller.signal });
            if (!response.ok) {
              await response.body?.cancel();
              if (response.status === 401) throw new HunterError("INVALID_KEY", "Hunter rejected the API key. Check the configured credentials.");
              if (response.status === 429) throw new HunterError("LIMIT_REACHED", "Hunter usage limit reached. Check the account balance.");
              if (response.status === 403) throw new HunterError("RATE_LIMITED", "Hunter rejected or rate-limited this contact lookup.");
              if (response.status >= 500) throw new HunterError("UNAVAILABLE", "Hunter contact lookup is temporarily unavailable.");
              throw new HunterError("INVALID_QUERY", "Hunter could not look up this company domain. Check account access and request limits.");
            }
            const mapped = mapHunterDomainSearchResponse(await readBody(response), new Date(now()));
            if (!mapped.ok || (mapped.company && mapped.company.domain !== domain)) {
              throw new HunterError("INVALID_RESPONSE", "Hunter returned an unexpected contact response.");
            }
            const seen = new Set<string>();
            const contacts = mapped.leads.filter(contact => {
              if (seen.has(contact.email)) return false;
              seen.add(contact.email); return true;
            }).slice(0, limit);
            return { domain, contacts, rejectedCount: mapped.rejected.length, retrievedAt: new Date(now()).toISOString() };
          })(),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => { controller.abort(); reject(new HunterError("TIMEOUT", "Hunter contact lookup timed out.")); }, timeoutMs);
          }),
        ]);
      } catch (error) {
        if (error instanceof HunterError) throw error;
        throw new HunterError("UNAVAILABLE", "Unable to reach Hunter for contact lookup. Try again later.");
      } finally { clearTimeout(timer); controller.abort(); pending--; }
    },
  };
}

let sharedClient: HunterContactsClient | undefined;
export function getHunterContactsClient() {
  if (!process.env.HUNTER_API_KEY?.trim()) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before contact lookup.");
  sharedClient ??= createHunterContactsClient({ apiKey: process.env.HUNTER_API_KEY });
  return sharedClient;
}
