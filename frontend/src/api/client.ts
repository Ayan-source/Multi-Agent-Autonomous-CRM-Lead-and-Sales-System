export interface HealthResponse {
  status: "ok";
}

export async function checkApiHealth(): Promise<HealthResponse> {
  const response = await fetch("/health", {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`API returned HTTP ${response.status}.`);
  }

  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    body.status !== "ok"
  ) {
    throw new Error("API returned an unexpected health response.");
  }

  return { status: "ok" };
}

export class ApiError extends Error {
  fields: Record<string, string>;
  status?:number;
  constructor(message: string, fields: Record<string, string> = {},status?:number) { super(message); this.fields = fields; this.status=status; }
}
export async function api<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { method, credentials: "same-origin", cache: "no-store", signal,
    headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (response.status === 401) window.dispatchEvent(new Event("session-expired"));
  if (response.ok && response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.error?.message ?? "Request failed.", data.error?.fields,response.status);
  return data;
}
