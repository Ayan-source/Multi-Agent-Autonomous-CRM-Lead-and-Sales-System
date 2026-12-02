import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api/client";
import type { Qualification } from "./Qualifications";
import { SimulatedContact } from "./SimulatedContact";

type Citation = { chunkId: string; documentId: string; sourceName: string; version: string; sourceLocation: string };
export type Draft = { responseId?: string | null; id: string; status: string; subject: string; body: string; tone: string; stale: boolean; suppressed: boolean; canApprove: boolean; canSimulate: boolean; errorCode: string | null; createdAt: string; reviewReason: string | null;
  grounding: { status: string; reason?: string; claims?: { text: string; citations: Citation[] }[] } };
const button = "rounded-md bg-brand px-4 py-2 text-sm text-on-brand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
function DraftCard({ draft, saved }: { draft: Draft; saved: () => void }) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function review(decision: "approved" | "rejected") {
    setBusy(true); setError("");
    try { await api(`/outreach-drafts/${draft.id}/review`, "PATCH", { decision, reason }); saved(); }
    catch (error) { setError(error instanceof Error ? error.message : "Saving the decision failed."); }
    finally { setBusy(false); }
  }
  return <article className="rounded-lg border border-line bg-canvas p-5"><div className="mb-3 flex flex-wrap justify-between gap-3"><h3 className="font-medium">{draft.subject || "Generating draft"}</h3><span className="text-xs text-muted">{draft.status.replaceAll("_", " ")}</span></div>
    {draft.responseId && <p className="mb-3 text-xs text-brand">ResponseAgent follow-up draft, based on the saved reply and product sources.</p>}{draft.suppressed && <p className="mb-3 text-sm text-danger">This contact opted out. Outreach is blocked.</p>}
    {draft.stale && !draft.suppressed && <p className="mb-3 text-sm text-warning">Lead fit, ICP or product sources changed. Generate a new draft before approval or contact.</p>}
    <p className="whitespace-pre-wrap break-words text-sm leading-7">{draft.body || "Generation is still pending. Reload to check the saved result."}</p>
    <details className="mt-4 text-sm"><summary className="cursor-pointer text-brand">Supporting product sources</summary><div className="mt-3 space-y-3">{draft.grounding.claims?.filter(claim => claim.citations.length).map((claim, index) => <div key={index} className="border-l-2 border-line pl-3"><p className="text-ink">{claim.text}</p>{claim.citations.map(source => <div key={source.chunkId} className="mt-2 text-xs text-muted"><Link to="/knowledge" className="text-brand underline">{source.sourceName} · {source.version}</Link><span className="ml-2 break-all">{source.sourceLocation}</span></div>)}</div>)}{draft.grounding.reason && <p className="text-xs text-muted">{draft.grounding.reason}</p>}</div></details>
    {draft.errorCode && <p className="mt-3 text-sm text-warning">Draft held or unavailable: {draft.errorCode.replaceAll("_", " ")}. Check the inputs and try a new generation.</p>}
    {draft.reviewReason && <p className="mt-4 text-xs text-muted">Saved review: {draft.reviewReason}</p>}
    {["pending_review", "held", "failed"].includes(draft.status) && <div className="mt-5 border-t border-line pt-4"><label className="block text-sm">Review reason<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={2} disabled={busy} className="mt-2 block w-full rounded-md border border-line p-3" /></label><div className="mt-3 flex flex-wrap gap-3"><button className={button} disabled={busy || !reason.trim() || !draft.canApprove} onClick={() => void review("approved")}>Approve draft</button><button className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50" disabled={busy || !reason.trim()} onClick={() => void review("rejected")}>Reject draft</button></div></div>}
    {draft.status === "approved" && <SimulatedContact draft={draft} />}
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
  </article>;
}

export function OutreachPanel({ leadId }: { leadId: string }) {
  const [data, setData] = useState<{ drafts: Draft[]; nextOffset: number | null } | null>(null); const [qualifications, setQualifications] = useState<Qualification[]>([]);
  const [qualificationId, setQualificationId] = useState(""); const [offset, setOffset] = useState(0); const [attempt, setAttempt] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const requestId = useRef(crypto.randomUUID());
  useEffect(() => {
    const controller = new AbortController(); setError("");
    void Promise.all([api<{ drafts: Draft[]; nextOffset: number | null }>(`/leads/${leadId}/outreach-drafts?limit=5&offset=${offset}`, "GET", undefined, controller.signal), api<{ qualifications: Qualification[] }>(`/leads/${leadId}/qualifications?limit=100`, "GET", undefined, controller.signal)])
      .then(([drafts, results]) => { if (!controller.signal.aborted) { setData(drafts); setQualifications(results.qualifications); } })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [leadId, offset, attempt]);
  const eligible = qualifications.filter(value => !value.stale && value.gate.status === "ready" && (value.category === "High Fit" || value.reviewItem?.status === "approved"));
  async function generate() {
    setBusy(true); setError("");
    try {
      await api(`/leads/${leadId}/outreach-drafts`, "POST", { qualificationId, requestId: requestId.current });
      requestId.current = crypto.randomUUID(); setOffset(0); setAttempt(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Generating a draft failed."); }
    finally { setBusy(false); }
  }
  return <section className="my-5 rounded-lg border border-line bg-canvas p-6" aria-labelledby="outreach-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="outreach-title" className="font-medium">Outreach drafts</h2><button className="text-sm text-brand underline" onClick={() => setAttempt(value => value + 1)}>Reload drafts and fit checks</button></div><p className="mt-2 text-sm leading-6 text-muted">Generate a short message from an eligible fit assessment and prepared product notes. This can make one model request. Every supported draft needs your approval.</p>
    <div className="my-5 flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1 text-sm">Eligible qualification<select value={qualificationId} disabled={busy} onChange={event => { setQualificationId(event.target.value); requestId.current = crypto.randomUUID(); }} className="mt-2 block w-full rounded-md border border-line bg-canvas p-3"><option value="">Choose a saved fit assessment</option>{eligible.map(value => <option key={value.id} value={value.id}>{value.icp.profile.description.slice(0, 70)} · {value.score}/100 · {new Date(value.createdAt).toLocaleString()}</option>)}</select></label><button className={button} disabled={busy || !eligible.some(value => value.id === qualificationId) || data?.drafts.some(draft => draft.suppressed)} onClick={() => void generate()}>{busy ? "Generating..." : "Generate draft"}</button></div>
    {!eligible.length && <p className="mb-4 text-sm text-muted">Qualify this lead and resolve any fit reviews, then reload this section.</p>}
    {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
    {!data ? !error && <p role="status">Loading drafts...</p> : <><div className="space-y-4">{data.drafts.map(draft => <DraftCard key={draft.id} draft={draft} saved={() => setAttempt(value => value + 1)} />)}</div>{!data.drafts.length && <p className="text-sm text-muted">No drafts saved for this lead yet.</p>}<div className="mt-4 flex gap-4 text-sm"><button disabled={!offset || busy} className="underline disabled:opacity-40" onClick={() => setOffset(Math.max(0, offset - 5))}>Previous</button><button disabled={data.nextOffset === null || busy} className="underline disabled:opacity-40" onClick={() => setOffset(data.nextOffset!)}>Next</button></div></>}
  </section>;
}
