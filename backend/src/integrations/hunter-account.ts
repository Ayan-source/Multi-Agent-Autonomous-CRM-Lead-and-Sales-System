type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
export interface HunterAccountStatus {
  httpStatus: number;
  authenticated: boolean;
  returnedAccountData: boolean;
  creditsRemaining?: number;
  searchesRemaining?: number;
  verificationsRemaining?: number;
}

/** Reads account status without returning identity details, keys, or raw provider errors. */
export async function checkHunterAccount(apiKey: string | undefined, fetcher: Fetcher = (url, init) => fetch(url, init)): Promise<HunterAccountStatus> {
  const key = apiKey?.trim();
  if (!key) throw new Error("Set HUNTER_API_KEY in backend/.env first.");
  let response: Response;
  try {
    response = await fetcher("https://api.hunter.io/v2/account", {
      headers: { "X-API-KEY": key }, redirect: "error", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new Error("Could not reach Hunter. Check internet access and try the account check from your own terminal."); }
  const result: HunterAccountStatus = { httpStatus: response.status, authenticated: false, returnedAccountData: false };
  if (!response.ok) { await response.body?.cancel(); return result; }
  let body: unknown;
  try {
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Empty response");
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 65536) { await reader.cancel(); throw new Error("Oversized response"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { throw new Error("Hunter returned an unexpected account response. No account details were displayed."); }
  function object(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
  }
  const data = object(object(body)?.data);
  if (!data) throw new Error("Hunter returned no account data.");
  result.authenticated = true; result.returnedAccountData = true;
  const requests = object(data.requests);
  function remaining(name: string) {
    const value = object(requests?.[name])?.remaining;
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  const credits = remaining("credits");
  if (credits !== undefined) result.creditsRemaining = credits;
  else {
    const searches = remaining("searches"), verifications = remaining("verifications");
    if (searches !== undefined) result.searchesRemaining = searches;
    if (verifications !== undefined) result.verificationsRemaining = verifications;
  }
  return result;
}
