import { HunterError } from "./hunter-discover.ts";
import { leadInput } from "../validators/crm.validation.ts";

const flags = ["regexp", "gibberish", "disposable", "webmail", "mx_records", "smtp_server", "smtp_check", "accept_all", "block"] as const;
export interface EmailVerificationResult {
  email: string;
  status: string;
  score: number | null;
  checks: Record<typeof flags[number], boolean | null>;
  checkedAt: string;
  providerVerifiedAt: string | null;
}
export interface HunterVerificationClient { verifyBusinessEmail(email: string): Promise<EmailVerificationResult> }
type Fetcher = (url: URL, options: RequestInit) => Promise<Response>;
function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === "object" && !Array.isArray(value); }
function invalid(): never { throw new HunterError("INVALID_RESPONSE", "Hunter returned an unexpected email verification response."); }

// Also validates saved evidence while returning only explicitly supported fields.
export function mapEmailVerification(body: unknown, email: string, checkedAt: Date): EmailVerificationResult {
  if (!record(body) || !record(body.data)) return invalid();
  const data = body.data;
  if (typeof data.email !== "string" || data.email.trim().toLowerCase() !== email) return invalid();
  if (typeof data.status !== "string" || !/^[a-z][a-z0-9_]{0,49}$/.test(data.status)) return invalid();
  const score = data.score ?? null;
  if (score !== null && (typeof score !== "number" || !Number.isInteger(score) || score < 0 || score > 100)) return invalid();
  const checks = {} as EmailVerificationResult["checks"];
  for (const flag of flags) {
    const value = data[flag] ?? null;
    if (value !== null && typeof value !== "boolean") return invalid();
    checks[flag] = value;
  }
  let providerVerifiedAt: string | null = null;
  if (data.verification !== undefined && data.verification !== null) {
    if (!record(data.verification)) return invalid();
    const date = data.verification.date;
    if (date !== undefined && date !== null) {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return invalid();
      const parsed = new Date(date);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return invalid();
      providerVerifiedAt = parsed.toISOString();
    }
  }
  return { email, status: data.status, score, checks, checkedAt: checkedAt.toISOString(), providerVerifiedAt };
}
async function readBody(response: Response) {
  if (!response.body) return invalid();
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > 65536) { await reader.cancel(); return invalid(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; } catch { return invalid(); }
}
export function createHunterVerificationClient(options: { apiKey?: string; fetcher?: Fetcher; timeoutMs?: number; now?: () => number } = {}): HunterVerificationClient {
  const fetcher = options.fetcher ?? ((url, init) => fetch(url, init));
  const now = options.now ?? Date.now;
  // Hunter can wait 20 seconds before returning 202; allow time to receive that response.
  const timeoutMs = options.timeoutMs ?? 25000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new HunterError("INVALID_CONFIG", "Invalid Hunter verification timeout configuration.");
  const requests: number[] = []; let pending = 0;
  return { async verifyBusinessEmail(input) {
    const email = leadInput({ email: input }).email!;
    const key = options.apiKey?.trim();
    if (!key) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before email verification.");
    const time = now();
    while (requests.length && requests[0] <= time - 60000) requests.shift();
    if (pending >= 2 || requests.length >= 30 || requests.filter(value => value > time - 1000).length >= 4) throw new HunterError("RATE_LIMITED", "Email verification is busy. Try again shortly.");
    const url = new URL("https://api.hunter.io/v2/email-verifier"); url.searchParams.set("email", email);
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
    requests.push(time); pending++;
    try {
      return await Promise.race([
        (async () => {
          const response = await fetcher(url, { method: "GET", redirect: "error", headers: { "X-API-KEY": key }, signal: controller.signal });
          if (response.status === 202) {
            await response.body?.cancel();
            return mapEmailVerification({ data: { email, status: "pending" } }, email, new Date(now()));
          }
          if (response.status !== 200) {
            await response.body?.cancel();
            if (response.status === 401) throw new HunterError("INVALID_KEY", "Hunter rejected the API key. Check the configured credentials.");
            if (response.status === 403) throw new HunterError("RATE_LIMITED", "Hunter rejected or rate-limited this verification.");
            if (response.status === 429) throw new HunterError("LIMIT_REACHED", "Hunter usage limit reached. Check the account balance.");
            if (response.status === 451) throw new HunterError("PROCESSING_RESTRICTED", "Hunter declined to process this address. Do not retry this verification.");
            if (response.status === 222) throw new HunterError("UNAVAILABLE", "The receiving mail server prevented verification. The previous result is unchanged.");
            if (response.status >= 500) throw new HunterError("UNAVAILABLE", "Hunter email verification is temporarily unavailable.");
            throw new HunterError("INVALID_QUERY", "Hunter could not verify this email. Check the address and account access.");
          }
          return mapEmailVerification(await readBody(response), email, new Date(now()));
        })(),
        new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new HunterError("TIMEOUT", "Hunter email verification timed out. The previous result is unchanged.")); }, timeoutMs); }),
      ]);
    } catch (error) {
      if (error instanceof HunterError) throw error;
      throw new HunterError("UNAVAILABLE", "Unable to reach Hunter for email verification. The previous result is unchanged.");
    } finally { clearTimeout(timer); controller.abort(); pending--; }
  } };
}
let sharedClient: HunterVerificationClient | undefined;
export function getHunterVerificationClient() {
  if (!process.env.HUNTER_API_KEY?.trim()) throw new HunterError("NOT_CONFIGURED", "Set HUNTER_API_KEY in backend/.env before email verification.");
  sharedClient ??= createHunterVerificationClient({ apiKey: process.env.HUNTER_API_KEY }); return sharedClient;
}
