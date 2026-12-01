import { useEffect, useState } from "react";
import { api } from "./api/client";
import { ToolAllowance, toolExhausted, type ToolBudget } from "./components/HunterAllowance";

type Verification = {
  id: string; email: string; status: string; score: number | null;
  checkedAt: string; providerVerifiedAt: string | null; expiresAt: string; stale: boolean;
  source: "live" | "cached" | "saved"; checks: Record<string, boolean | null>;
};
type Lead = { id: string; email: string; verificationStatus: string | null; verifiedAt: string | null };
const meanings: Record<string, string> = {
  valid: "Hunter reports this address as valid. Delivery is not guaranteed.",
  invalid: "Hunter reports this address as invalid.",
  accept_all: "The mail server accepts any address at this domain. This mailbox is not individually confirmed.",
  unknown: "Hunter could not determine deliverability. Keep this result uncertain.",
  pending: "Hunter is still checking. Wait at least one minute, then use Verify email to check again. There is no automatic polling.",
  webmail: "This is a webmail address. This category alone does not confirm a business mailbox.",
  disposable: "Hunter identified a disposable email address.",
};
const button = "rounded-md bg-brand px-4 py-2 text-sm font-medium text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export function VerificationPanel({ lead }: { lead: Lead }) {
  const [result, setResult] = useState<Verification | null>(null);
  const [budget, setBudget] = useState<ToolBudget | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError("");
    void Promise.all([
      api<{ verification: Verification | null }>(`/leads/${lead.id}/verification`, "GET", undefined, controller.signal),
      api<{ budget: ToolBudget }>("/email-verifications/budget", "GET", undefined, controller.signal),
    ]).then(([saved, allowance]) => { if (!controller.signal.aborted) { setResult(saved.verification); setBudget(allowance.budget); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [lead.id, lead.email, attempt]);
  async function verify(refresh: boolean) {
    if (!window.confirm(refresh ? "Request a fresh verification from Hunter? This can use Hunter credits and an app attempt." : "Verify this saved email? Fresh cached results are reused; otherwise this can use Hunter credits and an app attempt.")) return;
    setBusy(true); setError("");
    try { setResult((await api<{ verification: Verification }>(`/leads/${lead.id}/verification`, "POST", { refresh })).verification); }
    catch (error) { setError(error instanceof Error ? error.message : "Verification failed."); }
    finally {
      try { setBudget((await api<{ budget: ToolBudget }>("/email-verifications/budget")).budget); } catch { /* Main action reports its error; preserve saved evidence. */ }
      setBusy(false);
    }
  }
  return <section className="my-5 rounded-lg border border-line bg-paper p-6" aria-labelledby="verification-title">
    <h2 id="verification-title" className="font-medium">Email verification</h2>
    <p className="mt-2 text-sm text-muted">Check deliverability for <span className="break-all">{lead.email}</span>. Verification does not approve outreach or send a message. Opening this screen never calls Hunter.</p>
    <ToolAllowance budget={budget} />
    <div className="my-4 flex flex-wrap gap-3"><button className={button} disabled={loading || busy} onClick={() => void verify(false)}>{busy ? "Checking email..." : "Verify email"}</button><button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={loading || busy || toolExhausted(budget)} onClick={() => void verify(true)}>Refresh from Hunter</button></div>
    {busy && <p className="mb-3 text-sm text-muted" role="status">Hunter may take about 20 seconds. No automatic retries will be made.</p>}
    {toolExhausted(budget) && <p className="mb-3 text-sm text-warning">Live verification allowance exhausted. Saved and fresh cached results remain available.</p>}
    {error && <p role="alert" className="mb-4 rounded-md border border-danger bg-danger-soft p-3 text-sm text-danger">{error}</p>}
    {loading ? <p role="status" className="text-sm">Loading saved verification...</p> : !result ? <p className="text-sm text-muted">No explicit verification saved for this address.{lead.verificationStatus && <> Historical provider status: <strong>{lead.verificationStatus}</strong>{lead.verifiedAt ? ` (${new Date(lead.verifiedAt).toLocaleDateString()})` : ""}.</>}</p> : <div className="rounded-md border border-line bg-canvas p-4">
      <p className="font-medium" role="status">{result.status.replaceAll("_", " ")}</p>
      <p className="mt-2 text-sm text-muted">{meanings[result.status] ?? "Unrecognized provider status. Review this result as uncertain."}</p>
      {result.checks.accept_all === true && result.status !== "accept_all" && <p className="mt-2 text-sm text-warning">Hunter also flagged this server as catch-all; this individual mailbox is not confirmed.</p>}
      <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-3"><div><dt className="text-muted">Deliverability score</dt><dd className="mt-1">{result.score === null ? "Unknown" : `${result.score}/100`}</dd></div><div><dt className="text-muted">Request checked at</dt><dd className="mt-1">{new Date(result.checkedAt).toLocaleString()}</dd></div><div><dt className="text-muted">Provider verification date</dt><dd className="mt-1">{result.providerVerifiedAt ? new Date(result.providerVerifiedAt).toLocaleDateString() : "Not supplied"}</dd></div></dl>
      <p className="mt-4 text-xs text-muted">{result.source === "live" ? "Live Hunter response" : result.source === "cached" ? "Cached response; no Hunter call" : "Saved response; no Hunter call"}. {result.stale ? "Cached result has expired." : `Cache expires ${new Date(result.expiresAt).toLocaleString()}.`}</p>
      <details className="mt-3 text-xs text-muted"><summary className="cursor-pointer">Provider checks</summary><dl className="mt-3 grid gap-2 sm:grid-cols-3">{Object.entries(result.checks).map(([key, value]) => <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{value === null ? "Unknown" : value ? "Yes" : "No"}</dd></div>)}</dl></details>
    </div>}
    <button className="mt-4 text-xs text-brand underline disabled:opacity-50" disabled={busy} onClick={() => setAttempt(value => value + 1)}>Reload saved verification and allowance</button>
  </section>;
}
