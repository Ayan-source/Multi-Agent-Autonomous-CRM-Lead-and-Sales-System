import { useEffect, useState } from "react";
import { api } from "./api/client";
import type { Draft } from "./Outreach";
type Simulation = { id: string; type: string; createdAt: string };
export function SimulatedContact({ draft }: { draft: Draft }) {
  const [activity, setActivity] = useState<Simulation | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api<{ activity: Simulation | null }>(`/outreach-drafts/${draft.id}/simulation`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setActivity(value.activity); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [draft.id]);
  async function simulate() {
    setBusy(true); setError("");
    try { setActivity((await api<{ activity: Simulation }>(`/outreach-drafts/${draft.id}/simulate`, "POST", {})).activity); }
    catch (error) { setError(error instanceof Error ? error.message : "Simulating contact failed."); }
    finally { setBusy(false); }
  }
  return <div className="mt-5 border-t border-line pt-4">{activity ? <p className="text-sm text-brand">Simulated contact recorded · {new Date(activity.createdAt).toLocaleString()}. No message was sent.</p> : <><p className="mb-3 text-xs text-muted">Records a simulated CRM contact only. No email or SMS is sent.</p><button disabled={busy || !draft.canSimulate || draft.suppressed} onClick={() => void simulate()} className="rounded-md border border-brand px-4 py-2 text-sm text-brand disabled:opacity-50">{busy ? "Recording..." : "Simulate contact"}</button></>}{error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}</div>;
}
